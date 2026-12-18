using System.Collections.Concurrent;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ReportBuilder.Web.Models;

namespace ReportBuilder.Web.Controllers
{
    [AllowAnonymous]
    public class DotNetAccountController : Controller
    {
        private readonly IConfiguration _configuration;
        private static readonly ConcurrentDictionary<string, (int count, DateTime until)> FailedLogins = new ConcurrentDictionary<string, (int, DateTime)>();

        public DotNetAccountController(IConfiguration configuration)
        {
            _configuration = configuration;
        }

        public class LoginViewModel
        {
            public string ReturnUrl { get; set; } = "";
            public string Email { get; set; } = "";
            public string Error { get; set; } = "";
            public bool ShowPassword { get; set; }
            public bool ShowSso { get; set; }
            public string SsoButtonText { get; set; } = "";
        }

        [HttpGet]
        public async Task<IActionResult> Login(string returnUrl = "", string error = "")
        {
            var s = await DotNetReportSignIn.GetSettingsAsync(_configuration);
            returnUrl = DotNetReportSignIn.SafeReturnUrl(returnUrl);
            if (!s.SignsInUsers) return LocalRedirect(returnUrl);
            if (!s.SignInPassword && s.SignInSso && string.IsNullOrEmpty(error)) return RedirectToAction(nameof(Sso), new { returnUrl });

            return View(new LoginViewModel
            {
                ReturnUrl = returnUrl,
                Error = error ?? "",
                ShowPassword = s.SignInPassword,
                ShowSso = s.SignInSso,
                SsoButtonText = string.IsNullOrWhiteSpace(s.SsoButtonText) ? "Sign in with single sign-on" : s.SsoButtonText
            });
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Login(string email, string password, string returnUrl = "")
        {
            var s = await DotNetReportSignIn.GetSettingsAsync(_configuration);
            returnUrl = DotNetReportSignIn.SafeReturnUrl(returnUrl);
            if (!s.SignsInUsers || !s.SignInPassword) return NotFound();

            var key = (HttpContext.Connection.RemoteIpAddress?.ToString() ?? "") + "|" + (email ?? "").Trim().ToLowerInvariant();
            if (FailedLogins.TryGetValue(key, out var failed) && failed.count >= 5 && failed.until > DateTime.UtcNow)
            {
                return View(Model(s, returnUrl, email, "Too many attempts. Please wait a few minutes and try again."));
            }

            var result = await DotNetReportSignIn.PasswordLoginAsync(_configuration, email, password);
            if (!result.ok)
            {
                FailedLogins.AddOrUpdate(key, (1, DateTime.UtcNow.AddMinutes(10)), (_, f) => (f.until > DateTime.UtcNow ? f.count + 1 : 1, DateTime.UtcNow.AddMinutes(10)));
                return View(Model(s, returnUrl, email, result.message));
            }
            FailedLogins.TryRemove(key, out _);

            var principal = DotNetReportSignIn.BuildPrincipal(result.claims, s, embed: false, isAdmin: result.isAdmin, out var error);
            if (principal == null) return View(Model(s, returnUrl, email, error));

            await HttpContext.SignInAsync(DotNetReportSignIn.Scheme, principal);
            return LocalRedirect(returnUrl);
        }

        [HttpGet]
        public async Task<IActionResult> Sso(string returnUrl = "")
        {
            var s = await DotNetReportSignIn.GetSettingsAsync(_configuration);
            if (!s.SignsInUsers || !s.SignInSso || string.IsNullOrWhiteSpace(s.SsoAuthority)) return NotFound();
            return Challenge(new AuthenticationProperties { RedirectUri = DotNetReportSignIn.SafeReturnUrl(returnUrl) }, DotNetReportSignIn.SsoScheme);
        }

        [HttpGet]
        public async Task<IActionResult> Embed(string token, string view = "", int? id = null, string returnUrl = "")
        {
            var s = await DotNetReportSignIn.GetSettingsAsync(_configuration);
            if (!s.SignsInUsers || !s.SignInEmbedLink) return NotFound();

            var claims = DotNetReportSignIn.ReadEmbedToken(token, s.EmbedLinkSecret, out var error);
            var principal = claims == null ? null : DotNetReportSignIn.BuildPrincipal(claims, s, embed: true, isAdmin: false, out error);
            if (principal == null)
            {
                Response.StatusCode = StatusCodes.Status401Unauthorized;
                return Content(error);
            }

            await HttpContext.SignInAsync(DotNetReportSignIn.Scheme, principal);

            var target = (view ?? "").ToLowerInvariant() switch
            {
                "dashboard" => "/DotNetReport/Dashboard" + (id.HasValue ? "?id=" + id.Value : ""),
                "query" => "/DotNetReport/Query",
                "" when !string.IsNullOrEmpty(returnUrl) => DotNetReportSignIn.SafeReturnUrl(returnUrl),
                _ => "/DotNetReport"
            };
            return LocalRedirect(target);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Logout()
        {
            await HttpContext.SignOutAsync(DotNetReportSignIn.Scheme);
            return RedirectToAction(nameof(Login));
        }

        private static LoginViewModel Model(DotNetReportSignInSettings s, string returnUrl, string email, string error) => new LoginViewModel
        {
            ReturnUrl = returnUrl,
            Email = email ?? "",
            Error = error ?? "",
            ShowPassword = s.SignInPassword,
            ShowSso = s.SignInSso,
            SsoButtonText = string.IsNullOrWhiteSpace(s.SsoButtonText) ? "Sign in with single sign-on" : s.SsoButtonText
        };
    }
}
