using System.Collections.Concurrent;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.Extensions.Options;

namespace ReportBuilder.Web.Models
{
    public class DataFilterRule
    {
        [JsonPropertyName("column")] public string Column { get; set; } = "";
        [JsonPropertyName("claim")] public string Claim { get; set; } = "";
        [JsonPropertyName("required")] public bool Required { get; set; }
        [JsonPropertyName("multi")] public bool Multi { get; set; }
    }

    public class AccessGrant
    {
        public List<string> Roles { get; set; } = new List<string>();
        public List<string> Users { get; set; } = new List<string>();
    }

    public class DotNetReportSignInSettings
    {
        public string LoginMode { get; set; } = "";
        public bool SignInPassword { get; set; }
        public bool SignInSso { get; set; }
        public bool SignInEmbedLink { get; set; }
        public bool EmbedShowMenu { get; set; }
        public string EmbedLinkSecret { get; set; } = "";
        public string EmbedAllowedOrigins { get; set; } = "";
        public string SsoAuthority { get; set; } = "";
        public string SsoClientId { get; set; } = "";
        public string SsoClientSecret { get; set; } = "";
        public string SsoUserIdClaim { get; set; } = "";
        public string SsoNameClaim { get; set; } = "";
        public string SsoRolesClaim { get; set; } = "";
        public string SsoClientIdClaim { get; set; } = "";
        public string SsoButtonText { get; set; } = "";
        public List<string> AdminModeRoles { get; set; } = new List<string>();
        public List<string> AdminModeUsers { get; set; } = new List<string>();
        public List<DataFilterRule> DataFilterRules { get; set; } = new List<DataFilterRule>();
        public Dictionary<string, AccessGrant> AccessGrants { get; set; } = new Dictionary<string, AccessGrant>();

        [JsonIgnore] public bool LoadFailed { get; set; }
        [JsonIgnore] public bool FromAppSettings { get; set; }
        [JsonIgnore] public string WorkspaceName { get; set; } = "";

        [JsonIgnore]
        public string Mode
        {
            get
            {
                var mode = (LoginMode ?? "").Trim().ToLowerInvariant();
                if (mode == "host") return DotNetReportSignIn.HostLoginAvailable ? mode : "dotnetreport";
                if (mode == "code" || mode == "dotnetreport") return mode;
                return SignInPassword || SignInSso || SignInEmbedLink ? "dotnetreport" : "code";
            }
        }

        [JsonIgnore] public bool SignsInUsers => Mode == "dotnetreport";
        [JsonIgnore] public bool SsoReady => !string.IsNullOrWhiteSpace(SsoAuthority) && !string.IsNullOrWhiteSpace(SsoClientId);
        [JsonIgnore] public bool UsesHostLogin => Mode == "host";
        [JsonIgnore] public bool IsActive => SignsInUsers || UsesHostLogin;
        [JsonIgnore] public List<DataFilterRule> ActiveRules => (DataFilterRules ?? new List<DataFilterRule>()).Where(r => !string.IsNullOrWhiteSpace(r.Column) && !string.IsNullOrWhiteSpace(r.Claim)).ToList();
    }

    public class DotNetReportSignedInUser
    {
        public string UserId { get; set; } = "";
        public string UserName { get; set; } = "";
        public string Email { get; set; } = "";
        public List<string> Roles { get; set; } = new List<string>();
        public string ClientId { get; set; } = "";
        public bool IsAdmin { get; set; }
    }

    public static class DotNetReportSignIn
    {
        public const string Scheme = "DotNetReport";
        public const string SsoScheme = "DotNetReportSso";
        public const string ClaimUserId = "dnr:uid";
        public const string ClaimName = "dnr:name";
        public const string ClaimEmail = "dnr:email";
        public const string ClaimRole = "dnr:role";
        public const string ClaimClientId = "dnr:client";
        public const string ClaimAdmin = "dnr:admin";
        public const string ClaimEmbed = "dnr:embed";

        private static readonly TimeSpan CacheFor = TimeSpan.FromMinutes(2);
        private static readonly TimeSpan MaxTokenLifetime = TimeSpan.FromMinutes(15);
        private static readonly Regex SafeFilterValue = new Regex(@"^[A-Za-z0-9 _.@:\-]{1,200}$", RegexOptions.Compiled);
        private static readonly Regex SafeOrigin = new Regex(@"^https?://[A-Za-z0-9.\-*]+(:\d+)?$", RegexOptions.Compiled);
        private static readonly HashSet<string> TokenReservedClaims = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "exp", "iat", "nbf", "jti", "iss", "aud" };
        private static readonly ConcurrentDictionary<string, DateTime> UsedTokens = new ConcurrentDictionary<string, DateTime>();
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
        private static readonly SemaphoreSlim LoadLock = new SemaphoreSlim(1, 1);

        private static DotNetReportSignInSettings _cached;
        private static DateTime _cachedUntil = DateTime.MinValue;
        private static string _ssoFingerprint = "";
        private static IOptionsMonitorCache<OpenIdConnectOptions> _ssoOptionsCache;
        public static bool HostLoginAvailable { get; set; } = true;

        public static IServiceCollection AddDotNetReportSignIn(this IServiceCollection services, IConfiguration configuration)
        {
            services.AddAuthentication()
                .AddCookie(Scheme, o =>
                {
                    o.Cookie.Name = ".DotNetReport.SignIn";
                    o.Cookie.SameSite = SameSiteMode.None;
                    o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
                    o.Cookie.HttpOnly = true;
                    o.ExpireTimeSpan = TimeSpan.FromHours(8);
                    o.SlidingExpiration = true;
                    o.LoginPath = "/DotNetAccount/Login";
                    o.AccessDeniedPath = "/DotNetAccount/Login";
                })
                .AddOpenIdConnect(SsoScheme, o =>
                {
                    o.SignInScheme = Scheme;
                    o.CallbackPath = "/dotnetreport/signin-oidc";
                    o.SignedOutCallbackPath = "/dotnetreport/signout-oidc";
                    o.ResponseType = "code";
                    o.UsePkce = true;
                    o.MapInboundClaims = false;
                    o.GetClaimsFromUserInfoEndpoint = true;
                    o.SaveTokens = false;
                    o.Scope.Clear();
                    o.Scope.Add("openid");
                    o.Scope.Add("profile");
                    o.Scope.Add("email");
                    o.CorrelationCookie.SameSite = SameSiteMode.None;
                    o.CorrelationCookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
                    o.NonceCookie.SameSite = SameSiteMode.None;
                    o.NonceCookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
                    o.Events = new OpenIdConnectEvents
                    {
                        OnTicketReceived = ctx =>
                        {
                            var s = GetSettings(configuration);
                            var principal = BuildPrincipal(ctx.Principal?.Claims ?? Enumerable.Empty<Claim>(), s, embed: false, isAdmin: false, out var error);
                            if (principal == null)
                            {
                                ctx.Response.Redirect("/DotNetAccount/Login?error=" + Uri.EscapeDataString(error));
                                ctx.HandleResponse();
                                return Task.CompletedTask;
                            }
                            ctx.Principal = principal;
                            return Task.CompletedTask;
                        },
                        OnRemoteFailure = ctx =>
                        {
                            ctx.Response.Redirect("/DotNetAccount/Login?error=" + Uri.EscapeDataString("Single sign-on failed. " + (ctx.Failure?.Message ?? "")));
                            ctx.HandleResponse();
                            return Task.CompletedTask;
                        }
                    };
                });

            services.AddOptions<OpenIdConnectOptions>(SsoScheme).Configure(o =>
            {
                var s = GetSettings(configuration);
                o.Authority = string.IsNullOrWhiteSpace(s.SsoAuthority) ? "https://sso-not-configured.invalid" : s.SsoAuthority.Trim();
                o.ClientId = string.IsNullOrWhiteSpace(s.SsoClientId) ? "not-configured" : s.SsoClientId.Trim();
                o.ClientSecret = string.IsNullOrWhiteSpace(s.SsoClientSecret) ? null : s.SsoClientSecret.Trim();
            });

            services.Configure<AntiforgeryOptions>(o =>
            {
                o.Cookie.SameSite = SameSiteMode.None;
                o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
            });

            services.Configure<CookiePolicyOptions>(o =>
            {
                o.OnAppendCookie = c =>
                {
                    if (c.CookieOptions.SameSite == SameSiteMode.None && !c.Context.Request.IsHttps) c.CookieOptions.SameSite = SameSiteMode.Lax;
                };
                o.OnDeleteCookie = c =>
                {
                    if (c.CookieOptions.SameSite == SameSiteMode.None && !c.Context.Request.IsHttps) c.CookieOptions.SameSite = SameSiteMode.Lax;
                };
            });

            return services;
        }

        public static WebApplication UseDotNetReportSignIn(this WebApplication app)
        {
            _ssoOptionsCache = app.Services.GetService<IOptionsMonitorCache<OpenIdConnectOptions>>();
            var defaultChallenge = app.Services.GetService<IAuthenticationSchemeProvider>()?.GetDefaultChallengeSchemeAsync().GetAwaiter().GetResult();
            HostLoginAvailable = defaultChallenge != null && defaultChallenge.Name != Scheme && defaultChallenge.Name != SsoScheme;
            var configuration = app.Configuration;

            app.UseCookiePolicy();
            app.UseAuthentication();
            app.Use(async (ctx, next) =>
            {
                var action = ctx.GetEndpoint()?.Metadata.GetMetadata<ControllerActionDescriptor>();
                var isHome = action != null && action.ControllerName.Equals("Home", StringComparison.OrdinalIgnoreCase);
                if (action == null || !(isHome || action.ControllerName.StartsWith("DotNet", StringComparison.OrdinalIgnoreCase)))
                {
                    await next();
                    return;
                }

                var s = await GetSettingsAsync(configuration);
                if (s.LoadFailed)
                {
                    ctx.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
                    await ctx.Response.WriteAsync("Can't load the sign-in settings from the Dotnet Report API service. Please try again shortly.");
                    return;
                }
                if (!s.IsActive || (isHome && !s.SignsInUsers))
                {
                    await next();
                    return;
                }

                if (isHome && (action.ActionName.Equals("Login", StringComparison.OrdinalIgnoreCase) || action.ActionName.Equals("Register", StringComparison.OrdinalIgnoreCase)))
                {
                    var back = ctx.Request.Query["returnUrl"].FirstOrDefault() ?? ctx.Request.Query["ReturnUrl"].FirstOrDefault() ?? "";
                    ctx.Response.Redirect("/DotNetAccount/Login" + (string.IsNullOrEmpty(back) ? "" : "?returnUrl=" + Uri.EscapeDataString(SafeReturnUrl(back))));
                    return;
                }

                ctx.Response.Headers["Content-Security-Policy"] = "frame-ancestors " + FrameAncestors(s);

                if (s.SignsInUsers && !DotNetReportAppMode.IsAppLinkRequest(ctx))
                {
                    var result = await ctx.AuthenticateAsync(Scheme);
                    ctx.User = result.Succeeded && result.Principal != null ? result.Principal : new ClaimsPrincipal(new ClaimsIdentity());
                }

                var isAccountPage = action.ControllerName.Equals("DotNetAccount", StringComparison.OrdinalIgnoreCase);
                var anonymous = ctx.GetEndpoint()?.Metadata.GetMetadata<IAllowAnonymous>() != null;
                if (isAccountPage || anonymous)
                {
                    await next();
                    return;
                }

                var isApi = action.ControllerName.Equals("DotNetReportApi", StringComparison.OrdinalIgnoreCase);
                if (ctx.User?.Identity?.IsAuthenticated != true)
                {
                    if (isApi)
                    {
                        ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                        await ctx.Response.WriteAsJsonAsync(new { Message = "Please sign in again" });
                        return;
                    }
                    if (s.UsesHostLogin)
                    {
                        try { await ctx.ChallengeAsync(); }
                        catch (InvalidOperationException) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; }
                        return;
                    }
                    ctx.Response.Redirect("/DotNetAccount/Login?returnUrl=" + Uri.EscapeDataString(ctx.Request.Path + ctx.Request.QueryString));
                    return;
                }

                var missing = ResolveUser(ctx.User, s).IsAdmin ? new List<string>() : MissingRequiredClaims(ctx.User, s);
                if (missing.Count > 0)
                {
                    ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                    var message = "Your sign-in is missing a valid value for: " + string.Join(", ", missing);
                    if (isApi) await ctx.Response.WriteAsJsonAsync(new { Message = message });
                    else await ctx.Response.WriteAsync(message);
                    return;
                }

                if (s.SignsInUsers && ctx.User.Identity.AuthenticationType == Scheme) AddPageAccess(ctx.User, s);

                await next();
            });
            return app;
        }

        public static DotNetReportSignInSettings GetSettings(IConfiguration configuration)
        {
            if (_cached != null && DateTime.UtcNow < _cachedUntil) return _cached;
            return GetSettingsAsync(configuration).GetAwaiter().GetResult();
        }

        public static async Task<DotNetReportSignInSettings> GetSettingsAsync(IConfiguration configuration)
        {
            if (_cached != null && DateTime.UtcNow < _cachedUntil) return _cached;

            await LoadLock.WaitAsync();
            try
            {
                if (_cached != null && DateTime.UtcNow < _cachedUntil) return _cached;
                var loaded = await LoadAsync(configuration);
                if (loaded.LoadFailed && _cached != null && !_cached.LoadFailed)
                {
                    _cachedUntil = DateTime.UtcNow.AddSeconds(30);
                    return _cached;
                }
                SetCached(loaded, loaded.LoadFailed ? TimeSpan.FromSeconds(15) : CacheFor);
                return loaded;
            }
            finally
            {
                LoadLock.Release();
            }
        }

        public static void ClearCache() => _cachedUntil = DateTime.MinValue;

        private static void SetCached(DotNetReportSignInSettings s, TimeSpan duration)
        {
            _cached = s;
            _cachedUntil = DateTime.UtcNow.Add(duration);
            var fingerprint = string.Join("|", s.SsoAuthority, s.SsoClientId, s.SsoClientSecret);
            if (fingerprint != _ssoFingerprint)
            {
                _ssoFingerprint = fingerprint;
                _ssoOptionsCache?.TryRemove(SsoScheme);
            }
        }

        private static async Task<DotNetReportSignInSettings> LoadAsync(IConfiguration configuration)
        {
            var local = configuration.GetSection("dotNetReport:signIn");
            if (local.Exists())
            {
                var fromConfig = local.Get<DotNetReportSignInSettings>() ?? new DotNetReportSignInSettings();
                fromConfig.FromAppSettings = true;
                return fromConfig;
            }

            var apiUrl = configuration.GetValue<string>("dotNetReport:apiUrl");
            var account = configuration.GetValue<string>("dotNetReport:accountApiToken");
            var dataConnect = configuration.GetValue<string>("dotNetReport:dataconnectApiToken");
            if (string.IsNullOrWhiteSpace(apiUrl) || string.IsNullOrWhiteSpace(account) || account.StartsWith("Your ", StringComparison.OrdinalIgnoreCase)) return new DotNetReportSignInSettings();

            try
            {
                var url = apiUrl.TrimEnd('/') + "/ReportApi/GetSignInSettings?account=" + Uri.EscapeDataString(account) + "&dataConnect=" + Uri.EscapeDataString(dataConnect ?? "");
                using var response = await Http.GetAsync(url);
                var status = (int)response.StatusCode;
                if (status >= 400 && status < 500) return new DotNetReportSignInSettings();
                if (!response.IsSuccessStatusCode) return new DotNetReportSignInSettings { LoadFailed = true };
                var json = await response.Content.ReadAsStringAsync();
                try
                {
                    var loaded = JsonSerializer.Deserialize<DotNetReportSignInSettings>(json, new JsonSerializerOptions { PropertyNameCaseInsensitive = true, NumberHandling = JsonNumberHandling.AllowReadingFromString })
                        ?? new DotNetReportSignInSettings();
                    loaded.WorkspaceName = await LoadWorkspaceNameAsync(apiUrl, account, dataConnect);
                    return loaded;
                }
                catch (JsonException)
                {
                    return new DotNetReportSignInSettings { LoadFailed = json.TrimStart().StartsWith("{") };
                }
            }
            catch
            {
                return new DotNetReportSignInSettings { LoadFailed = true };
            }
        }

        private static async Task<string> LoadWorkspaceNameAsync(string apiUrl, string account, string dataConnect)
        {
            if (string.IsNullOrWhiteSpace(dataConnect)) return "";
            try
            {
                var url = apiUrl.TrimEnd('/') + "/ReportApi/GetDataConnections?account=" + Uri.EscapeDataString(account) + "&dataConnect=" + Uri.EscapeDataString(dataConnect);
                using var response = await Http.GetAsync(url);
                if (!response.IsSuccessStatusCode) return "";
                using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
                if (doc.RootElement.ValueKind != JsonValueKind.Array) return "";
                foreach (var dc in doc.RootElement.EnumerateArray())
                {
                    var guid = dc.TryGetProperty("DataConnectGuid", out var g) ? g.ToString() : "";
                    if (string.Equals(guid, dataConnect.Trim(), StringComparison.OrdinalIgnoreCase))
                        return dc.TryGetProperty("DataConnectName", out var n) ? n.ToString() : "";
                }
            }
            catch { }
            return "";
        }

        private static string FrameAncestors(DotNetReportSignInSettings s)
        {
            var origins = (s.EmbedAllowedOrigins ?? "")
                .Split(new[] { ',', ' ', ';', '\n', '\r' }, StringSplitOptions.RemoveEmptyEntries)
                .Select(o => o.Trim().TrimEnd('/'))
                .Where(o => o == "*" || SafeOrigin.IsMatch(o))
                .Distinct(StringComparer.OrdinalIgnoreCase);
            return string.Join(" ", new[] { "'self'" }.Concat(origins));
        }

        public static string SafeReturnUrl(string returnUrl)
        {
            if (string.IsNullOrEmpty(returnUrl) || !returnUrl.StartsWith("/") || returnUrl.StartsWith("//") || returnUrl.StartsWith("/\\")) return "/DotNetReport";
            return returnUrl;
        }

        private static List<string> Values(IEnumerable<Claim> claims, params string[] types)
        {
            foreach (var type in types.Where(t => !string.IsNullOrWhiteSpace(t)))
            {
                var values = claims.Where(c => string.Equals(c.Type, type.Trim(), StringComparison.OrdinalIgnoreCase))
                    .Select(c => c.Value?.Trim())
                    .Where(v => !string.IsNullOrEmpty(v))
                    .Distinct()
                    .ToList();
                if (values.Count > 0) return values;
            }
            return new List<string>();
        }

        private static string First(IEnumerable<Claim> claims, params string[] types) => Values(claims, types).FirstOrDefault() ?? "";

        public static DotNetReportSignedInUser ResolveUser(ClaimsPrincipal principal, DotNetReportSignInSettings s)
        {
            var claims = principal?.Claims?.ToList() ?? new List<Claim>();
            if (claims.Any(c => c.Type == ClaimUserId))
            {
                return new DotNetReportSignedInUser
                {
                    UserId = First(claims, ClaimUserId),
                    UserName = First(claims, ClaimName),
                    Email = First(claims, ClaimEmail),
                    Roles = Values(claims, ClaimRole),
                    ClientId = First(claims, ClaimClientId),
                    IsAdmin = First(claims, ClaimAdmin) == "1"
                };
            }

            var user = new DotNetReportSignedInUser
            {
                UserId = First(claims, s.SsoUserIdClaim, "sub", ClaimTypes.NameIdentifier, "oid", "email", ClaimTypes.Email, ClaimTypes.Name),
                UserName = First(claims, s.SsoNameClaim, "name", ClaimTypes.Name, "preferred_username", "email", ClaimTypes.Email),
                Email = First(claims, "email", ClaimTypes.Email, "preferred_username", "upn"),
                Roles = Values(claims, s.SsoRolesClaim, "roles", "role", ClaimTypes.Role, "groups"),
                ClientId = First(claims, s.SsoClientIdClaim, "tenant_id", "clientId", "ClientId", "client_id")
            };
            if (string.IsNullOrEmpty(user.UserName)) user.UserName = user.UserId;
            return user;
        }

        public static bool IsAdmin(DotNetReportSignedInUser user, DotNetReportSignInSettings s)
        {
            return user.IsAdmin || Matches(user, s.AdminModeRoles, s.AdminModeUsers);
        }

        public static readonly string[] GrantablePermissions =
        {
            DotNetReportPermissions.ManageAccess, DotNetReportPermissions.ManageUsers, DotNetReportPermissions.ManageHeaderFooter,
            DotNetReportPermissions.ViewSql, DotNetReportPermissions.ViewOnly
        };

        public const string SetupPageGrant = "SetupPage";

        public static void AddPageAccess(ClaimsPrincipal principal, DotNetReportSignInSettings s)
        {
            var user = ResolveUser(principal, s);
            var grants = s.AccessGrants ?? new Dictionary<string, AccessGrant>();
            bool granted(string key) => grants.Any(g => string.Equals(g.Key, key, StringComparison.OrdinalIgnoreCase) && g.Value != null && Matches(user, g.Value.Roles, g.Value.Users));
            var types = new List<string>();
            if (granted(SetupPageGrant)) types.Add(ClaimsStore.AllowSetupPageAccess);
            if (granted(DotNetReportPermissions.ManageUsers)) types.Add(ClaimsStore.AllowManageUsersAndRoles);
            if (IsAdmin(user, s)) types.Add(ClaimsStore.AllowAdminMode);
            if (user.IsAdmin) types.AddRange(new[] { ClaimsStore.AllowSetupPageAccess, ClaimsStore.AllowManageUsersAndRoles });
            if (!(principal.Identity is ClaimsIdentity identity)) return;
            foreach (var type in types.Where(t => !principal.HasClaim(c => c.Type == t))) identity.AddClaim(new Claim(type, "1"));
        }

        public static List<string> GrantedPermissions(DotNetReportSignedInUser user, DotNetReportSignInSettings s)
        {
            var grants = s.AccessGrants ?? new Dictionary<string, AccessGrant>();
            return GrantablePermissions
                .Where(p => grants.Any(g => string.Equals(g.Key, p, StringComparison.OrdinalIgnoreCase) && g.Value != null && Matches(user, g.Value.Roles, g.Value.Users)))
                .ToList();
        }

        private static bool Matches(DotNetReportSignedInUser user, List<string> roles, List<string> users)
        {
            roles = roles ?? new List<string>();
            users = users ?? new List<string>();
            return (user.Roles ?? new List<string>()).Any(r => roles.Contains(r, StringComparer.OrdinalIgnoreCase))
                || (!string.IsNullOrEmpty(user.UserId) && users.Contains(user.UserId, StringComparer.OrdinalIgnoreCase))
                || (!string.IsNullOrEmpty(user.Email) && users.Contains(user.Email, StringComparer.OrdinalIgnoreCase));
        }

        public static List<string> MissingRequiredClaims(ClaimsPrincipal principal, DotNetReportSignInSettings s)
        {
            var claims = principal?.Claims?.ToList() ?? new List<Claim>();
            return s.ActiveRules.Where(r => r.Required && FilterValues(claims, r).Count == 0).Select(r => r.Claim).Distinct().ToList();
        }

        private static List<string> FilterValues(List<Claim> claims, DataFilterRule rule)
        {
            var values = Values(claims, rule.Claim).Where(v => SafeFilterValue.IsMatch(v)).ToList();
            return rule.Multi ? values : values.Take(1).ToList();
        }

        public static Dictionary<string, string> BuildDataFilters(ClaimsPrincipal principal, DotNetReportSignInSettings s)
        {
            var claims = principal?.Claims?.ToList() ?? new List<Claim>();
            var filters = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var rule in s.ActiveRules)
            {
                var values = FilterValues(claims, rule);
                if (values.Count > 0) filters[rule.Column.Trim()] = string.Join(",", values);
            }
            return filters;
        }

        public static void ApplySignedInUser(HttpContext ctx, DotNetReportSettings settings, IConfiguration configuration)
        {
            if (ctx == null) return;
            var s = GetSettings(configuration);
            if (!s.IsActive) return;

            var principal = ctx.User;
            if (principal?.Identity?.IsAuthenticated != true) return;
            if (s.SignsInUsers && principal.Identity.AuthenticationType != Scheme) return;

            var user = ResolveUser(principal, s);
            settings.UserId = user.UserId;
            settings.UserName = user.UserName;
            settings.UserIdForSchedule = user.UserId;
            settings.CurrentUserRole = user.Roles;
            settings.ClientId = user.ClientId;
            settings.CanUseAdminMode = IsAdmin(user, s);
            settings.Permissions = (settings.Permissions ?? new List<string>()).Concat(GrantedPermissions(user, s)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();

            var ruleFilters = BuildDataFilters(principal, s);
            if (ruleFilters.Count > 0)
            {
                var merged = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                try
                {
                    var existing = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(JsonSerializer.Serialize((object)settings.DataFilters ?? new { }));
                    if (existing != null)
                        foreach (var kv in existing) merged[kv.Key] = kv.Value.ValueKind == JsonValueKind.String ? kv.Value.GetString() : kv.Value.ToString();
                }
                catch { }
                foreach (var kv in ruleFilters) merged[kv.Key] = kv.Value;
                settings.DataFilters = merged;
            }
        }

        public static ClaimsPrincipal BuildPrincipal(IEnumerable<Claim> source, DotNetReportSignInSettings s, bool embed, bool isAdmin, out string error)
        {
            error = "";
            var raw = source.Where(c => !c.Type.StartsWith("dnr:") && !ClaimsStore.AllClaims.Any(k => string.Equals(k.Type, c.Type, StringComparison.OrdinalIgnoreCase)) && (c.Value ?? "").Length <= 2000).ToList();
            var user = ResolveUser(new ClaimsPrincipal(new ClaimsIdentity(raw)), s);
            if (string.IsNullOrEmpty(user.UserId))
            {
                error = "The sign-in did not include a user id.";
                return null;
            }

            var claims = new List<Claim>
            {
                new Claim(ClaimUserId, user.UserId),
                new Claim(ClaimName, string.IsNullOrEmpty(user.UserName) ? user.UserId : user.UserName),
            };
            if (!string.IsNullOrEmpty(user.Email)) claims.Add(new Claim(ClaimEmail, user.Email));
            if (!string.IsNullOrEmpty(user.ClientId)) claims.Add(new Claim(ClaimClientId, user.ClientId));
            claims.AddRange(user.Roles.Select(r => new Claim(ClaimRole, r)));
            if (isAdmin) claims.Add(new Claim(ClaimAdmin, "1"));
            if (embed) claims.Add(new Claim(ClaimEmbed, "1"));
            claims.AddRange(raw.Select(c => new Claim(c.Type, c.Value)));

            var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, Scheme, ClaimName, ClaimRole));
            var missing = isAdmin ? new List<string>() : MissingRequiredClaims(principal, s);
            if (missing.Count > 0)
            {
                error = "The sign-in is missing a valid value for: " + string.Join(", ", missing);
                return null;
            }
            return principal;
        }

        public static List<Claim> ReadEmbedToken(string token, string secret, out string error)
        {
            error = "";
            if (string.IsNullOrWhiteSpace(secret)) { error = "Embed links are not set up."; return null; }
            var parts = (token ?? "").Split('.');
            if (parts.Length != 3) { error = "The sign-in link is not valid."; return null; }

            try
            {
                using var header = JsonDocument.Parse(Base64UrlDecode(parts[0]));
                if (!header.RootElement.TryGetProperty("alg", out var alg) || alg.GetString() != "HS256") { error = "The sign-in link is not valid."; return null; }

                using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(secret));
                var expected = hmac.ComputeHash(Encoding.ASCII.GetBytes(parts[0] + "." + parts[1]));
                var actual = Base64UrlDecode(parts[2]);
                if (!CryptographicOperations.FixedTimeEquals(expected, actual)) { error = "The sign-in link is not valid."; return null; }

                using var payload = JsonDocument.Parse(Base64UrlDecode(parts[1]));
                var root = payload.RootElement;
                var now = DateTimeOffset.UtcNow;
                if (!root.TryGetProperty("exp", out var expEl) || !expEl.TryGetInt64(out var exp)) { error = "The sign-in link has no expiry."; return null; }
                var expires = DateTimeOffset.FromUnixTimeSeconds(exp);
                if (expires < now.AddSeconds(-30)) { error = "The sign-in link has expired."; return null; }
                var issued = root.TryGetProperty("iat", out var iatEl) && iatEl.TryGetInt64(out var iat) ? DateTimeOffset.FromUnixTimeSeconds(iat) : now;
                if (expires - issued > MaxTokenLifetime || expires - now > MaxTokenLifetime) { error = "The sign-in link lasts too long. Use 15 minutes or less."; return null; }
                if (root.TryGetProperty("nbf", out var nbfEl) && nbfEl.TryGetInt64(out var nbf) && DateTimeOffset.FromUnixTimeSeconds(nbf) > now.AddSeconds(30)) { error = "The sign-in link is not valid yet."; return null; }

                var tokenId = root.TryGetProperty("jti", out var jti) && jti.ValueKind == JsonValueKind.String ? "jti:" + jti.GetString() : "sig:" + parts[2];
                foreach (var old in UsedTokens.Where(kv => kv.Value < DateTime.UtcNow).Select(kv => kv.Key).ToList()) UsedTokens.TryRemove(old, out _);
                if (!UsedTokens.TryAdd(tokenId, expires.UtcDateTime.AddMinutes(1))) { error = "The sign-in link was already used."; return null; }

                var claims = new List<Claim>();
                foreach (var prop in root.EnumerateObject())
                {
                    if (TokenReservedClaims.Contains(prop.Name)) continue;
                    if (prop.Value.ValueKind == JsonValueKind.Array)
                    {
                        foreach (var item in prop.Value.EnumerateArray())
                            if (item.ValueKind != JsonValueKind.Object && item.ValueKind != JsonValueKind.Array && item.ValueKind != JsonValueKind.Null)
                                claims.Add(new Claim(prop.Name, item.ValueKind == JsonValueKind.String ? item.GetString() : item.ToString()));
                    }
                    else if (prop.Value.ValueKind != JsonValueKind.Object && prop.Value.ValueKind != JsonValueKind.Null)
                    {
                        claims.Add(new Claim(prop.Name, prop.Value.ValueKind == JsonValueKind.String ? prop.Value.GetString() : prop.Value.ToString()));
                    }
                }
                return claims;
            }
            catch
            {
                error = "The sign-in link is not valid.";
                return null;
            }
        }

        private static byte[] Base64UrlDecode(string value)
        {
            var s = value.Replace('-', '+').Replace('_', '/');
            switch (s.Length % 4)
            {
                case 2: s += "=="; break;
                case 3: s += "="; break;
            }
            return Convert.FromBase64String(s);
        }

        public static async Task<(bool ok, string message, List<Claim> claims, bool isAdmin)> PasswordLoginAsync(IConfiguration configuration, string email, string password)
        {
            var apiUrl = configuration.GetValue<string>("dotNetReport:apiUrl");
            var form = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                { "account", configuration.GetValue<string>("dotNetReport:accountApiToken") ?? "" },
                { "dataConnect", configuration.GetValue<string>("dotNetReport:dataconnectApiToken") ?? "" },
                { "email", email ?? "" },
                { "password", password ?? "" }
            });
            try
            {
                using var response = await Http.PostAsync(apiUrl.TrimEnd('/') + "/ReportApi/LoginAccountUser", form);
                var json = await response.Content.ReadAsStringAsync();
                using var doc = JsonDocument.Parse(json);
                var root = doc.RootElement;
                if (!response.IsSuccessStatusCode && !root.TryGetProperty("success", out _))
                    return (false, "Password sign-in isn't available from the Dotnet Report API service this app uses. Use single sign-on, or ask your admin.", null, false);
                if (!response.IsSuccessStatusCode || !root.TryGetProperty("success", out var ok) || ok.ValueKind != JsonValueKind.True)
                    return (false, "Invalid email or password", null, false);

                var u = root.GetProperty("user");
                string str(string name) => u.TryGetProperty(name, out var v) && v.ValueKind != JsonValueKind.Null ? v.ToString() : "";
                var claims = new List<Claim> { new Claim("sub", str("id")), new Claim("email", str("email")), new Claim("name", string.IsNullOrEmpty(str("name")) ? str("email") : str("name")) };
                if (u.TryGetProperty("roles", out var roles) && roles.ValueKind == JsonValueKind.Array)
                    claims.AddRange(roles.EnumerateArray().Select(r => new Claim("roles", r.ToString())));
                if (u.TryGetProperty("clientIds", out var clients) && clients.ValueKind == JsonValueKind.Array)
                    claims.AddRange(clients.EnumerateArray().Select(c => new Claim("tenant_id", c.ToString())));
                var isAdmin = u.TryGetProperty("isPrimary", out var primary) && primary.ValueKind == JsonValueKind.True;
                return (true, "", claims, isAdmin);
            }
            catch
            {
                return (false, "Can't reach the Dotnet Report API service. Please try again shortly.", null, false);
            }
        }
    }
}
