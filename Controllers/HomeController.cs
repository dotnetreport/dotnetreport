using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Newtonsoft.Json;
using ReportBuilder.Web.Helper;
using ReportBuilder.Web.Models;
using System.Security.Claims;
using System.Text.Json;

namespace ReportBuilder.Web.Controllers
{
    [Authorize]
    public class HomeController : Controller
    {
        private readonly IConfiguration _configuration;
        private readonly SignInManager<IdentityUser> _signInManager;
        private readonly UserManager<IdentityUser> _userManager;
        private readonly DotNetUserApiController _userApiController;
        public HomeController(SignInManager<IdentityUser> signInManager, UserManager<IdentityUser> userManager, DotNetUserApiController dotNetUserApiController)
        {
            _signInManager = signInManager;
            _userManager = userManager;
            _userApiController=dotNetUserApiController;
                var builder = new ConfigurationBuilder()
                 .SetBasePath(Directory.GetCurrentDirectory())
                 .AddJsonFile("appsettings.json", optional: true, reloadOnChange: true);
            _configuration = builder.Build();

        }
        public IActionResult Index()
        {
            ViewBag.NewAccount = TempData["IsNewAccount"] != null && (bool)TempData["IsNewAccount"];
            TempData["IsNewAccount"] = false;
            return View();
        }

        [AllowAnonymous]
        public IActionResult Login()
        {
            if (User.Identity.IsAuthenticated)
            {
                return RedirectToAction("Index", "Home");
            }

            return View();
        }

        [AllowAnonymous]
        public IActionResult Register()
        {
            if (User.Identity.IsAuthenticated)
            {
                return RedirectToAction("Index", "Home");
            }
            if (DotNetReportHelper.IsAccountConfigured)
            {
                TempData["AuthNotice"] = RegisterClosedMessage;
                return RedirectToAction("Login", "Home");
            }

            return View();
        }

        private const string RegisterClosedMessage = "This app is already set up for a Dotnet Report account. To get access, ask your account admin to add you as a user.";

        private async Task LoginUser(string email, string contact, bool dotnetAdmin, List<ClaimInfo> userclaims = null, List<string> roles = null, bool isPersistent = false)
        {
            var claims = new List<Claim>
                    {
                        new Claim(ClaimTypes.Email, email),
                        new Claim(ClaimTypes.NameIdentifier, contact),
                        new Claim("http://schemas.microsoft.com/accesscontrolservice/2010/07/claims/identityprovider", "AspNet.Identity"),
                        new Claim(ClaimTypes.Name, contact)
                    };

            if (userclaims != null)
            {
                claims.AddRange(userclaims.Select(uc => new Claim(uc.Type, uc.Value)));
            }
            if (roles != null)
            {
                claims.AddRange(roles.Select(role => new Claim(ClaimTypes.Role, role)));
            }
            var claimsIdentity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
            var claimsPrincipal = new ClaimsPrincipal(claimsIdentity);

            // isPersistent = true  → browser stores cookie on disk; survives browser/app close.
            // isPersistent = false → session cookie; Electron persists it via its user-data store
            //                        but a 365-day server-side expiry is still applied so the
            //                        cookie is always honoured after Data Protection keys persist.
            var authProperties = new AuthenticationProperties
            {
                IsPersistent = isPersistent,
                ExpiresUtc = DateTimeOffset.UtcNow.AddDays(365)
            };

            await HttpContext.SignInAsync(
                IdentityConstants.ApplicationScheme,
                new ClaimsPrincipal(claimsIdentity), authProperties);
            HttpContext.User = claimsPrincipal;

        }

        [HttpPost]
        [AllowAnonymous]
        [ValidateAntiForgeryToken]
        public async Task<ActionResult> Login(LoginViewModel model, string? returnUrl)
        {
            if (!ModelState.IsValid)
            {
                return View(model);
            }
            var settings = new DotNetReportSettings
            {
                ApiUrl = _configuration.GetValue<string>("dotNetReport:accountapiurl"),
            };
            try
            {
                using (var client = new HttpClient())
                {
                    // try to login with dotnet report account first
                    var content = new FormUrlEncodedContent(new[]
                    {
                         new KeyValuePair<string, string>("Email", model.Email),
                         new KeyValuePair<string, string>("Password", model.Password)
                });
                    var response = await client.PostAsync(new Uri(settings.ApiUrl + "/account/login"), content);
                    response.EnsureSuccessStatusCode();
                    var stringContent = await response.Content.ReadAsStringAsync();
                    var loginResult = JsonConvert.DeserializeObject<LoginResult>(stringContent) ?? new LoginResult
                    {
                        Success = false,
                        Message = "Could not Login, please try again."
                    };

                    if (loginResult.Success)
                    {
                        var configuredKey = DotNetReportHelper.ConfiguredAccountKey;
                        var switchAccount = DotNetReportHelper.IsDesktopApp || configuredKey == "";
                        if (!switchAccount && !string.Equals(configuredKey, loginResult.AccountKey?.Trim(), StringComparison.OrdinalIgnoreCase))
                        {
                            ViewBag.LoginError = "Your sign-in is for a different Dotnet Report account than the one this app is set up for. Ask your account admin to add you as a user.";
                            ModelState.AddModelError(string.Empty, ViewBag.LoginError);
                            return View(model);
                        }
                        SessionHelper.SetUserRoles(HttpContext, loginResult.User.AllRoles);
                        SessionHelper.SetCurrentUserRoles(HttpContext, loginResult.User.Roles);
                        await LoginUser(model.Email, loginResult.PrimaryContact, true, loginResult.User.Claims, loginResult.User.Roles, model.RememberMe);
                        if (switchAccount)
                        {
                            DotNetReportHelper.UpdateConfigurationFile(loginResult.AccountKey, loginResult.PrivateKey, loginResult.DataConnect);
                        }
                        _userApiController.UseAccountKey(loginResult.AccountKey);
                        var usersResult = await _userApiController.LoadUsers();
                        if (usersResult.Result is OkObjectResult okResult)
                        {
                            var apiResult = okResult.Value as ApiResult<List<UserViewModel>>;
                            if (apiResult != null && apiResult.Success)
                            {
                                SessionHelper.SetUsers(HttpContext, apiResult.data);
                            }
                        }
                        if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
                        {
                            return Redirect(returnUrl);
                        }
                        else
                        {
                            return RedirectToAction("Index", "Home");
                        }
                    }
                    else
                    {
                        // check if we can login with local account
                        var result = await _signInManager.PasswordSignInAsync(model.Email, model.Password, isPersistent: false, lockoutOnFailure: false);
                        if (result.Succeeded)
                        {
                            // Redirect or return success response
                            return RedirectToAction("Index", "Home");
                        }
                    }
                    ModelState.AddModelError(string.Empty, loginResult.Message);
                    return View(model);
                }
            }
            catch (Exception ex)
            {
                ModelState.AddModelError(string.Empty, ex.Message);
                return View(model);

            }
        }

        [HttpPost]
        public async Task<ActionResult> LogOut()
        {
            await HttpContext.SignOutAsync(IdentityConstants.ApplicationScheme);
            HttpContext.Session.Clear(); // drop the previous user's roles and user list

            return RedirectToAction("Index", "Home");
        }


        [HttpPost]
        [AllowAnonymous]
        [ValidateAntiForgeryToken]
        public async Task<ActionResult> Register(RegisterViewModel model)
        {
            if (DotNetReportHelper.IsAccountConfigured)
            {
                TempData["AuthNotice"] = RegisterClosedMessage;
                return RedirectToAction("Login", "Home");
            }

            model.IpAddress = HttpContext.Connection.RemoteIpAddress?.ToString();
            var errors = new List<string>();

            if (!ModelState.IsValid)
            {
                return View(model);
            }

            var settings = new DotNetReportSettings
            {
                ApiUrl = _configuration.GetValue<string>("dotNetReport:accountapiurl"),
            };
            using (var client = new HttpClient())
            {
                var content = new FormUrlEncodedContent(new[]
                {
                         new KeyValuePair<string, string>("PrimaryContact", model.PrimaryContact),
                         new KeyValuePair<string, string>("Email", model.Email),
                         new KeyValuePair<string, string>("IpAddress", model.IpAddress)
                });
                var response = await client.PostAsync(new Uri(settings.ApiUrl + "/account/register"), content);
                var stringContent = await response.Content.ReadAsStringAsync();
                using (JsonDocument document = JsonDocument.Parse(stringContent))
                {
                    JsonElement root = document.RootElement;
                    if (root.TryGetProperty("Success", out JsonElement successElement) && successElement.ValueKind == JsonValueKind.True)
                    {
                        string accountApiKey = root.GetProperty("AccountApiKey").GetString();
                        string privateApiKey = root.GetProperty("PrivateApiKey").GetString();
                        string dataConnectKey = root.GetProperty("DataConnectKey").GetString();
                        DotNetReportHelper.UpdateConfigurationFile(accountApiKey, privateApiKey, dataConnectKey, onlyIfEmpty: true);

                        await LoginUser(model.Email, model.PrimaryContact, true);

                        TempData["IsNewAccount"] = true;
                        return RedirectToAction("Index", "Home");
                    }
                    else
                    {
                        JsonElement errorsElement;
                        if (root.TryGetProperty("Errors", out errorsElement) && errorsElement.ValueKind == JsonValueKind.Array)
                        {
                            foreach (JsonElement error in errorsElement.EnumerateArray())
                            {
                                errors.Add(error.GetString());
                            }
                        }
                    }
                }

                ModelState.AddModelError(string.Empty, "Account could not be created. Please try again");
                errors.ForEach(e => ModelState.AddModelError(string.Empty, e));
                return View(model);
            }
        }

    }
}
