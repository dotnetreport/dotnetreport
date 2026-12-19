using System.Net.Http.Headers;
using System.Reflection;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace ReportBuilder.Web.Models
{
    public enum DotNetReportAppModes
    {
        Full,
        Ui,
        Api
    }

    public static class DotNetReportAppMode
    {
        public const string ApiPathPrefix = "/api/DotNetReportApi";
        public const string AppLinkScheme = "DotNetReportAppLink";
        public const string VersionHeader = "X-DotnetReport-App";
        private const string AppLinkItem = "dnr:applink";
        private const string Issuer = "dotnetreport-ui";
        private const string Audience = "dotnetreport-api";
        private static readonly TimeSpan TokenLifetime = TimeSpan.FromMinutes(2);
        private static readonly HashSet<string> ForwardRequestHeaders = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "Accept", "Accept-Language", "User-Agent", "X-Requested-With" };
        private static readonly HashSet<string> ForwardResponseHeaders = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "Content-Disposition", "Cache-Control", "Content-Language", "Last-Modified", "ETag" };
        private static readonly HttpClient Http = new HttpClient(new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false }) { Timeout = TimeSpan.FromMinutes(10) };

        public static DotNetReportAppModes Mode { get; private set; } = DotNetReportAppModes.Full;
        public static string FrontEndApiUrl { get; private set; } = "";
        private static byte[] _secret = Array.Empty<byte>();

        public static string Version { get; } =
            (typeof(DotNetReportAppMode).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion ?? typeof(DotNetReportAppMode).Assembly.GetName().Version?.ToString() ?? "")
            .Split('+')[0];

        public static string VersionHeaderValue => "dotnetreport/" + Version + " (" + Mode.ToString().ToLowerInvariant() + ")";

        public static bool ServesPages => Mode != DotNetReportAppModes.Api;
        public static bool ServesApi => Mode != DotNetReportAppModes.Ui;
        public static bool RunsJobs => Mode != DotNetReportAppModes.Ui;

        public static string ConfigDirectory(IWebHostEnvironment env)
        {
            var dir = Environment.GetEnvironmentVariable("DOTNETREPORT_CONFIG_DIR");
            return string.IsNullOrWhiteSpace(dir) ? Path.Combine(env.ContentRootPath, "App_Data") : dir;
        }

        public static IServiceCollection AddDotNetReportAppMode(this IServiceCollection services, IConfiguration configuration, IWebHostEnvironment env)
        {
            var mode = (configuration.GetValue<string>("dotNetReport:appMode") ?? "").Trim();
            Mode = mode.Equals("ui", StringComparison.OrdinalIgnoreCase) ? DotNetReportAppModes.Ui
                 : mode.Equals("api", StringComparison.OrdinalIgnoreCase) ? DotNetReportAppModes.Api
                 : DotNetReportAppModes.Full;
            FrontEndApiUrl = (configuration.GetValue<string>("dotNetReport:frontEndApiUrl") ?? "").Trim().TrimEnd('/');
            _secret = Encoding.UTF8.GetBytes(configuration.GetValue<string>("dotNetReport:appLinkSecret") ?? "");

            if (Mode != DotNetReportAppModes.Full && _secret.Length < 32)
                throw new InvalidOperationException("dotNetReport:appLinkSecret must be at least 32 characters when dotNetReport:appMode is ui or api. Use the same value on the screens app and the front-end API app.");
            if (Mode == DotNetReportAppModes.Ui && !Uri.TryCreate(FrontEndApiUrl, UriKind.Absolute, out _))
                throw new InvalidOperationException("dotNetReport:frontEndApiUrl must be the address of the front-end API app when dotNetReport:appMode is ui, for example https://reports-api.example.com");

            var keys = new DirectoryInfo(Path.Combine(ConfigDirectory(env), "keys"));
            try
            {
                keys.Create();
                services.AddDataProtection().SetApplicationName("DotnetReport").PersistKeysToFileSystem(keys);
            }
            catch (Exception)
            {
                services.AddDataProtection().SetApplicationName("DotnetReport");
            }

            if (Mode == DotNetReportAppModes.Api)
            {
                var original = services.LastOrDefault(d => d.ServiceType == typeof(IAntiforgery));
                if (original?.ImplementationType != null)
                {
                    var inner = original.ImplementationType;
                    services.RemoveAll<IAntiforgery>();
                    services.AddSingleton<IAntiforgery>(sp => new AppLinkAntiforgery((IAntiforgery)ActivatorUtilities.CreateInstance(sp, inner)));
                }
            }

            return services;
        }

        public static WebApplication UseDotNetReportAppLink(this WebApplication app)
        {
            app.Use(async (ctx, next) =>
            {
                var path = ctx.Request.Path;
                if (Mode == DotNetReportAppModes.Api && !path.Equals("/dotnetreport/version", StringComparison.OrdinalIgnoreCase) && !path.StartsWithSegments("/api", StringComparison.OrdinalIgnoreCase))
                {
                    var action = ctx.GetEndpoint()?.Metadata.GetMetadata<ControllerActionDescriptor>();
                    if (action != null || path == "/" || path.StartsWithSegments("/dotnetreport", StringComparison.OrdinalIgnoreCase))
                    {
                        ctx.Response.StatusCode = StatusCodes.Status404NotFound;
                        await ctx.Response.WriteAsJsonAsync(new { Message = "This is the Dotnet Report front-end API. Open the reports from the screens app." });
                        return;
                    }
                }

                if (Mode == DotNetReportAppModes.Api && path.StartsWithSegments(ApiPathPrefix, StringComparison.OrdinalIgnoreCase))
                {
                    var header = ctx.Request.Headers.Authorization.ToString();
                    var principal = header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) ? ReadToken(header.Substring(7).Trim(), out var error) : null;
                    if (principal != null)
                    {
                        ctx.User = principal;
                        ctx.Items[AppLinkItem] = true;
                    }
                    else if (ctx.GetEndpoint()?.Metadata.GetMetadata<IAllowAnonymous>() == null)
                    {
                        ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                        await ctx.Response.WriteAsJsonAsync(new { Message = "This front-end API only accepts calls from the Dotnet Report screens app." });
                        return;
                    }
                }
                await next();
            });
            return app;
        }

        public static WebApplication UseDotNetReportAppMode(this WebApplication app)
        {
            app.Use(async (ctx, next) =>
            {
                var path = ctx.Request.Path;
                if (path.Equals("/dotnetreport/version", StringComparison.OrdinalIgnoreCase))
                {
                    ctx.Response.Headers.CacheControl = "no-store";
                    await ctx.Response.WriteAsJsonAsync(new { product = "Dotnet Report", version = Version, mode = Mode.ToString().ToLowerInvariant() });
                    return;
                }

                if (Mode == DotNetReportAppModes.Ui && path.StartsWithSegments(ApiPathPrefix, StringComparison.OrdinalIgnoreCase))
                {
                    await ForwardAsync(ctx);
                    return;
                }

                await next();
            });
            return app;
        }

        public static bool IsAppLinkRequest(HttpContext ctx) => ctx?.Items.ContainsKey(AppLinkItem) == true;

        private static async Task ForwardAsync(HttpContext ctx)
        {
            var policy = ctx.GetEndpoint()?.Metadata.GetMetadata<IAntiforgeryPolicy>();
            if (policy is ValidateAntiForgeryTokenAttribute && !HttpMethods.IsGet(ctx.Request.Method) && !HttpMethods.IsHead(ctx.Request.Method))
            {
                var antiforgery = ctx.RequestServices.GetRequiredService<IAntiforgery>();
                if (!await antiforgery.IsRequestValidAsync(ctx))
                {
                    ctx.Response.StatusCode = StatusCodes.Status400BadRequest;
                    await ctx.Response.WriteAsJsonAsync(new { Message = "Your session expired. Please reload the page." });
                    return;
                }
            }

            var target = FrontEndApiUrl + ctx.Request.Path + ctx.Request.QueryString;
            using var request = new HttpRequestMessage(new HttpMethod(ctx.Request.Method), target);
            foreach (var h in ctx.Request.Headers)
                if (ForwardRequestHeaders.Contains(h.Key)) request.Headers.TryAddWithoutValidation(h.Key, h.Value.ToArray());
            request.Headers.TryAddWithoutValidation("X-Forwarded-For", ctx.Connection.RemoteIpAddress?.ToString() ?? "");
            request.Headers.TryAddWithoutValidation("X-Forwarded-Host", ctx.Request.Host.ToString());
            request.Headers.TryAddWithoutValidation("X-Forwarded-Proto", ctx.Request.Scheme);
            request.Headers.TryAddWithoutValidation(VersionHeader, VersionHeaderValue);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", CreateToken(ctx.User));

            if (!HttpMethods.IsGet(ctx.Request.Method) && !HttpMethods.IsHead(ctx.Request.Method))
            {
                request.Content = new StreamContent(ctx.Request.Body);
                if (!string.IsNullOrEmpty(ctx.Request.ContentType)) request.Content.Headers.TryAddWithoutValidation("Content-Type", ctx.Request.ContentType);
            }

            HttpResponseMessage response;
            try
            {
                response = await Http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ctx.RequestAborted);
            }
            catch (Exception ex) when (ex is HttpRequestException || ex is TaskCanceledException)
            {
                if (ctx.RequestAborted.IsCancellationRequested) return;
                ctx.Response.StatusCode = StatusCodes.Status502BadGateway;
                await ctx.Response.WriteAsJsonAsync(new { Message = "Can't reach the Dotnet Report front-end API at " + FrontEndApiUrl + ". " + ex.Message });
                return;
            }

            using (response)
            {
                ctx.Response.StatusCode = (int)response.StatusCode;
                foreach (var h in response.Headers)
                    if (ForwardResponseHeaders.Contains(h.Key)) ctx.Response.Headers[h.Key] = h.Value.ToArray();
                foreach (var h in response.Content.Headers)
                    if (h.Key.Equals("Content-Type", StringComparison.OrdinalIgnoreCase) || ForwardResponseHeaders.Contains(h.Key)) ctx.Response.Headers[h.Key] = h.Value.ToArray();
                await response.Content.CopyToAsync(ctx.Response.Body, ctx.RequestAborted);
            }
        }

        private static string CreateToken(ClaimsPrincipal user)
        {
            var now = DateTimeOffset.UtcNow;
            var claims = new List<object>();
            if (user?.Identity?.IsAuthenticated == true)
                foreach (var c in user.Claims) claims.Add(new[] { c.Type, c.Value });
            var payload = new Dictionary<string, object>
            {
                ["iss"] = Issuer,
                ["aud"] = Audience,
                ["iat"] = now.ToUnixTimeSeconds(),
                ["exp"] = now.Add(TokenLifetime).ToUnixTimeSeconds(),
                ["auth"] = user?.Identity?.IsAuthenticated == true ? user.Identity.AuthenticationType ?? "" : "",
                ["claims"] = claims
            };
            var head = Base64Url(Encoding.UTF8.GetBytes("{\"alg\":\"HS256\",\"typ\":\"JWT\"}"));
            var body = Base64Url(JsonSerializer.SerializeToUtf8Bytes(payload));
            using var hmac = new HMACSHA256(_secret);
            return head + "." + body + "." + Base64Url(hmac.ComputeHash(Encoding.ASCII.GetBytes(head + "." + body)));
        }

        private static ClaimsPrincipal ReadToken(string token, out string error)
        {
            error = "";
            var parts = (token ?? "").Split('.');
            if (parts.Length != 3 || _secret.Length < 32) { error = "Invalid token."; return null; }
            using (var hmac = new HMACSHA256(_secret))
            {
                var expected = hmac.ComputeHash(Encoding.ASCII.GetBytes(parts[0] + "." + parts[1]));
                byte[] actual;
                try { actual = FromBase64Url(parts[2]); } catch { error = "Invalid token."; return null; }
                if (!CryptographicOperations.FixedTimeEquals(expected, actual)) { error = "Invalid token signature."; return null; }
            }

            try
            {
                using var doc = JsonDocument.Parse(FromBase64Url(parts[1]));
                var root = doc.RootElement;
                if (root.GetProperty("iss").GetString() != Issuer || root.GetProperty("aud").GetString() != Audience) { error = "Wrong token audience."; return null; }
                var exp = root.GetProperty("exp").GetInt64();
                var iat = root.GetProperty("iat").GetInt64();
                var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                if (exp < now - 30 || iat > now + 60 || exp - iat > (long)TokenLifetime.TotalSeconds) { error = "Token expired."; return null; }

                var auth = root.TryGetProperty("auth", out var a) ? a.GetString() : "";
                var claims = new List<Claim>();
                if (root.TryGetProperty("claims", out var list))
                    foreach (var c in list.EnumerateArray())
                        claims.Add(new Claim(c[0].GetString() ?? "", c[1].GetString() ?? ""));
                var identity = string.IsNullOrEmpty(auth) ? new ClaimsIdentity() : new ClaimsIdentity(claims, auth);
                return new ClaimsPrincipal(identity);
            }
            catch (Exception)
            {
                error = "Invalid token.";
                return null;
            }
        }

        private static string Base64Url(byte[] bytes) => Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

        private static byte[] FromBase64Url(string s)
        {
            s = s.Replace('-', '+').Replace('_', '/');
            switch (s.Length % 4) { case 2: s += "=="; break; case 3: s += "="; break; }
            return Convert.FromBase64String(s);
        }

        private sealed class AppLinkAntiforgery : IAntiforgery
        {
            private readonly IAntiforgery _inner;
            public AppLinkAntiforgery(IAntiforgery inner) { _inner = inner; }
            public AntiforgeryTokenSet GetAndStoreTokens(HttpContext httpContext) => _inner.GetAndStoreTokens(httpContext);
            public AntiforgeryTokenSet GetTokens(HttpContext httpContext) => _inner.GetTokens(httpContext);
            public Task<bool> IsRequestValidAsync(HttpContext httpContext) => IsAppLinkRequest(httpContext) ? Task.FromResult(true) : _inner.IsRequestValidAsync(httpContext);
            public Task ValidateRequestAsync(HttpContext httpContext) => IsAppLinkRequest(httpContext) ? Task.CompletedTask : _inner.ValidateRequestAsync(httpContext);
            public void SetCookieTokenAndHeader(HttpContext httpContext) => _inner.SetCookieTokenAndHeader(httpContext);
        }
    }
}
