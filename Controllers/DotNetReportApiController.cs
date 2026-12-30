using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Newtonsoft.Json.Linq;
using ReportBuilder.Web.Helper;
using ReportBuilder.Web.Models;
using System.Data;
using System.Net;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Web;
using JsonConvert = Newtonsoft.Json.JsonConvert;

namespace ReportBuilder.Web.Controllers
{
    [Authorize]
    [Route("api/[controller]/[action]")]
    [ApiController]
    public class DotNetReportApiController : ControllerBase
    {
        private readonly IConfiguration _configuration;
        public readonly static string _configFileName = "appsettings.dotnetreport.json";
        public DotNetReportApiController(IConfiguration configuration)
        {
            DotNetReportHelper.UseConfiguration(configuration);
            _configuration = DotNetReportHelper.StaticConfig; // appsettings.json with appsettings.dotnetreport.json on top
        }

        public DotNetReportSettings GetSettings()
        {
            DotNetReportHelper.dbtype = DbTypes.MS_SQL.ToDbString();

            var tokenConfig = DotNetReportHelper.StaticConfig;

            var settings = new DotNetReportSettings
            {
                ApiUrl = _configuration.GetValue<string>("dotNetReport:apiUrl"),
                AccountApiToken = tokenConfig.GetValue<string>("dotNetReport:accountApiToken"),
                DataConnectApiToken = tokenConfig.GetValue<string>("dotNetReport:dataconnectApiToken")
            };

            var appSettings = DotNetReportHelper.GetAppSettings();
            var userConfig = "";
            var dbConfig = DotNetReportHelper.GetDbConnectionSettings(settings.AccountApiToken, settings.DataConnectApiToken);
            if (dbConfig != null && dbConfig["UserConfig"] != null)
            {
                userConfig = dbConfig["UserConfig"].ToString();
            }

            if (!string.IsNullOrEmpty(appSettings.backendApiUrl))
            {
                settings.ApiUrl = appSettings.backendApiUrl;
            }

            // Populate the values below using your Application Roles/Claims if applicable
            settings.ClientId = "";  // You can pass your multi-tenant client id here to track their reports and folders
            settings.UserId = ""; // You can pass your current authenticated user id here to track their reports and folders            
            settings.UserName = "";
            // CurrentUserRole — prefer session, fall back to ClaimTypes.Role claims baked in the
            // auth cookie so roles survive an app restart (session cleared, cookie still valid).
            var currentUserRoles = SessionHelper.GetCurrentUserRoles(HttpContext);
            if (!currentUserRoles.Any())
            {
                currentUserRoles = (User as ClaimsPrincipal)?.Claims
                    .Where(c => c.Type == ClaimTypes.Role)
                    .Select(c => c.Value)
                    .ToList() ?? new List<string>();
                if (currentUserRoles.Any())
                    SessionHelper.SetCurrentUserRoles(HttpContext, currentUserRoles); // repopulate session
            }
            settings.CurrentUserRole = currentUserRoles;
            settings.UserIdForFilter = settings.UserId;
            settings.UserIdForSchedule = settings.UserId;
            settings.ClientIds = new List<string>() { }; // Populate all your application's client/tenant ids, ex  { "ACME", "CONTOSO" }

            settings.Users = SessionHelper.GetUsers(HttpContext)?.Any() == true ? SessionHelper.GetUsers(HttpContext) : new List<dynamic>();

            // UserRoles (all system roles) — prefer session; if empty fall back to the current
            // user's own roles so at minimum role-based filtering still works after restart.
            var userRoles = SessionHelper.GetUserRoles(HttpContext);
            if (!userRoles.Any() && currentUserRoles.Any())
                userRoles = currentUserRoles;
            settings.UserRoles = userRoles;
            settings.CanUseAdminMode = ClaimsHelper.HasAnyRequiredClaim(User as ClaimsPrincipal, ClaimsStore.AllowAdminMode); // Set to true only if current user can use Admin mode to setup reports, dashboard and schema
            settings.Permissions = new List<string>(); // optional, ex { DotNetReportPermissions.ManageAccess }
            settings.DataFilters = new { }; // add global data filters to apply as needed https://dotnetreport.com/kb/docs/advance-topics/global-filters/

            DotNetReportSignIn.ApplySignedInUser(HttpContext, settings, _configuration);

            // View Only wins over Admin Mode
            if (GetUserPermissions(settings).Contains(DotNetReportPermissions.ViewOnly)) settings.CanUseAdminMode = false;

            DotNetReportHelper.CurrentDataFilters = JsonSerializer.Serialize(settings.DataFilters);

            if (userConfig == "dnr-managed")
            {
               //Handle Dnr-Managed Code
            }

            return settings;
        }

        public class GetLookupListParameters
        {
            public string lookupSql { get; set; }
            public string connectKey { get; set; }
            public string token { get; set; } = "";
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public IActionResult GetLookupList(GetLookupListParameters model)
        {
            string lookupSql = model.lookupSql;
            string connectKey = model.connectKey;
            var qry = new SqlQuery();
            var sql = DotNetReportHelper.Decrypt(lookupSql);
            if (sql.StartsWith("{\"sql\""))
            {
                qry = JsonSerializer.Deserialize<SqlQuery>(sql);
                sql = qry.sql;
                DotNetReportHelper.dbtype = qry.dbType;
            }

            // Uncomment if you want to restrict max records returned
            sql = sql.Substring(0, 0) + "SELECT DISTINCT TOP 500 " + sql.Substring(0 + "SELECT ".Length);
            string token = model.token;
            string lastToken = "";
            if (sql.Contains("{{token}}"))
            {
                token = Uri.UnescapeDataString(token);
                if (!string.IsNullOrWhiteSpace(token))
                {
                    var parts = token
                        .Split(',', StringSplitOptions.RemoveEmptyEntries);

                    if (parts.Length > 0)
                    {
                        lastToken = parts[parts.Length - 1].Trim();
                    }
                }
                lastToken = lastToken.Replace("'", "");
                sql = sql.Replace("{{token}}", $"'%{lastToken}%'");
            }
            sql = ConvertTopQuery(sql, DotNetReportHelper.dbtype);
            var json = new StringBuilder();
            var dt = new DataTable();

            var connect = DotNetReportHelper.GetConnection();
            var dbConfig = DotNetReportHelper.GetDbConnectionSettings(connect.AccountApiKey, connect.DatabaseApiKey);
            if (dbConfig == null)
            {
                throw new Exception("Data Connection settings not found");
            }

            var dbtype = dbConfig["DatabaseType"].ToString();
            string connectionString = dbConfig["ConnectionString"].ToString();
            IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(dbtype);
            dt = databaseConnection.ExecuteQuery(connectionString, sql, qry.parameters);

            var data = new List<object>();
            foreach (DataRow dr in dt.Rows)
            {
                var id = dr[0];
                var text = dr[1];
                // Skip null, DBNull, or empty values
                if (id == null || id is DBNull || string.IsNullOrEmpty(id.ToString()) || 
                    text == null || text is DBNull || string.IsNullOrWhiteSpace(text.ToString()))
                    continue;

                data.Add(new { id = id, text = text });
            }

            return Ok(data);
        }

        public class PostReportApiCallMode
        {
            public string? method { get; set; }
            public string? headerJson { get; set; } = "";
            public bool useReportHeader { get; set; }
            public string? headerClientId { get; set; } = "";
            public int id { get; set; }
            public string? name { get; set; } = "";
            public bool isDefault { get; set; }
            public string? footerJson { get; set; } = "";
            public bool useReportFooter { get; set; }
            public string? footerClientId { get; set; } = "";
            public bool includeOnEveryPage { get; set; }
            public string? userId { get; set; }
            public bool adminMode { get; set; }

        }

        public class ReportApiCallModel
        {
            public string method { get; set; }
            public string model { get; set; }
            public string? userId { get; set; }
        }

        public class SaveExportSessionRequest
        {
            public string? clientId { get; set; }
            public string? userId { get; set; }
            public string? currentUserRole { get; set; } // comma separated
            public string? dataFilters { get; set; } // json string
            public int reportId { get; set; }
            public string? reportSql { get; set; }
            public string? connectKey { get; set; }
        }

        // Allow Anonymous by design for hosts serving views from a separate project. Caller must be authenticated,
        // or send dotNetReport:exportSessionKey server-to-server. 
        [HttpPost]
        [AllowAnonymous]
        public async Task<IActionResult> SaveExportSession([FromBody] SaveExportSessionRequest data)
        {
            DotNetReportSettings settings;

            if (User?.Identity?.IsAuthenticated == true)
            {
                settings = GetSettings();
            }
            else
            {
                var exportKey = _configuration.GetValue<string>("dotNetReport:exportSessionKey");
                Request.Headers.TryGetValue("X-DotNetReport-Export-Key", out var providedKey);

                if (string.IsNullOrEmpty(exportKey) || !System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(
                        Encoding.UTF8.GetBytes(exportKey), Encoding.UTF8.GetBytes(providedKey.ToString() ?? "")))
                {
                    return Unauthorized(new { Message = "Export sessions can only be created by an authenticated user or a host supplying dotNetReport:exportSessionKey" });
                }

                settings = new DotNetReportSettings
                {
                    ClientId = HttpUtility.HtmlDecode(data?.clientId ?? ""),
                    UserId = HttpUtility.HtmlDecode(data?.userId ?? ""),
                    CurrentUserRole = HttpUtility.HtmlDecode(data?.currentUserRole ?? "")
                        .Split(',', StringSplitOptions.RemoveEmptyEntries)
                        .ToList(),
                    DataFilters = string.IsNullOrEmpty(data?.dataFilters)
                        ? new { }
                        : JsonSerializer.Deserialize<object>(HttpUtility.HtmlDecode(data.dataFilters)) ?? new { }
                };
            }

            var exportId = ExportSessionStore.Save(new ExportSession
            {
                Settings = settings,
                ReportId = data?.reportId ?? 0,
                ReportSql = data?.reportSql,
                ConnectKey = data?.connectKey
            });

            return Ok(new { exportId });
        }

        [AllowAnonymous]
        public async Task<IActionResult> CallReportApiUnAuth(string method, string model, string exportId)
        {
            var session = ExportSessionStore.Get(exportId);
            if (session == null)
                return Unauthorized();
            // Use GetSettings() so tokens come from StaticConfig (appsettings.dotnetreport.json),
            // then restore the user context that was saved at print time.
            var exportSettings = session.Settings;
            var settings = GetSettings();
            settings.ClientId = exportSettings.ClientId;
            settings.UserId = exportSettings.UserId;
            settings.UserName = exportSettings.UserName;
            settings.UserIdForFilter = exportSettings.UserIdForFilter;
            settings.UserIdForSchedule = exportSettings.UserIdForSchedule;
            settings.CurrentUserRole = exportSettings.CurrentUserRole;
            settings.DataFilters = exportSettings.DataFilters;
            settings.CanUseAdminMode = true;
            DotNetReportHelper.CurrentDataFilters = JsonSerializer.Serialize(settings.DataFilters ?? new { });
            return await ExecuteCallReportApi(method, model, null, settings);
        }

        // For front ends not served by the Razor views (Angular, React), which have no token on the page
        [HttpGet]
        public IActionResult GetAntiForgeryToken([FromServices] Microsoft.AspNetCore.Antiforgery.IAntiforgery antiforgery)
        {
            var tokens = antiforgery.GetAndStoreTokens(HttpContext);
            return Ok(new { token = tokens.RequestToken });
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> PostReportApi(PostReportApiCallMode data)
        {
            string method = data.method;
            return await CallReportApi(method, JsonSerializer.Serialize(data), data.userId);
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> RunReportApi(DotNetReportApiCall data)
        {
            return await CallReportApi(data.Method, JsonSerializer.Serialize(data), data.userId);
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> CallPostReportApi(ReportApiCallModel data)
        {
            return await CallReportApi(data.method, data.model, data.userId);
        }

        [HttpGet]
        public async Task<IActionResult> CallReportApi(string? method, string? model, string? userId = "")
        {
            var settings = GetSettings();
            if (!string.IsNullOrEmpty(settings.UserId) && settings.UserId != userId)
            {
                throw new Exception("User context mismatch");
            }
            try
            {
                return string.IsNullOrEmpty(method) || string.IsNullOrEmpty(model) ? Ok() : await ExecuteCallReportApi(method, model, userId);
            }
            catch (HttpRequestException ex) when (ex.StatusCode == null)
            {
                return ApiUnavailable();
            }
        }

        // no response at all, so the API service isn't running or the url is wrong
        private IActionResult ApiUnavailable()
        {
            var settings = GetSettings();
            return StatusCode(503, new { Message = "Can't reach the Dotnet Report API service" + (settings.CanUseAdminMode ? " at " + settings.ApiUrl : "") + ". Please make sure it's running." });
        }

        // Account level changes are only available in Admin Mode, the front end flag can be tampered with so check it here too
        private static readonly string[] AdminOnlyApiMethods = new[]
        {
            "/ReportApi/SaveFolderData",
            "/ReportApi/DeleteFolder",
            "/ReportApi/ChangeAccountSettings",
            "/ReportApi/GetAccountInfo",
            "/ReportApi/SaveAccountRole",
            "/ReportApi/DeleteAccountRole",
            "/ReportApi/SaveDataDrivenQuery",
            "/ReportApi/DeleteDataDrivenQuery"
        };

        // Admin Mode or the matching permission; the Api checks again
        private static readonly Dictionary<string, string> PermissionApiMethods = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { "/ReportApi/SaveReportAccess", DotNetReportPermissions.ManageAccess },
            { "/ReportApi/SaveFolderAccess", DotNetReportPermissions.ManageAccess },
            { "/ReportApi/SaveDashboardAccess", DotNetReportPermissions.ManageAccess },
            { "/ReportApi/SaveReportHeader", DotNetReportPermissions.ManageHeaderFooter },
            { "/ReportApi/SaveReportFooter", DotNetReportPermissions.ManageHeaderFooter },
            { "/ReportApi/DeleteReportHeader", DotNetReportPermissions.ManageHeaderFooter },
            { "/ReportApi/SaveAccountUser", DotNetReportPermissions.ManageUsers },
            { "/ReportApi/DeleteAccountUser", DotNetReportPermissions.ManageUsers },
            { "/ReportApi/SetAccountUserPassword", DotNetReportPermissions.ManageUsers }
        };

        // Called only by this server, never forwarded from the browser
        private static readonly string[] ServerOnlyApiMethods = new[]
        {
            "/ReportApi/LoginAccountUser",
            "/ReportApi/CreatePasswordResetToken",
            "/ReportApi/ResetAccountUserPassword",
            "/ReportApi/GetSignInSettings"
        };

        // Set only from GetSettings, never from the browser
        private static readonly string[] ServerOnlyApiKeys = new[] { "clientId", "userId", "userRole", "userPermissions", "enforcePermissions" };

        private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, (DateTime expires, List<string> permissions)> PermissionCache
            = new System.Collections.Concurrent.ConcurrentDictionary<string, (DateTime, List<string>)>();

        public static void ClearPermissionCache() => PermissionCache.Clear();

        // Cached for a minute per user
        public List<string> GetUserPermissions(DotNetReportSettings settings)
        {
            var codePermissions = settings.Permissions ?? new List<string>();
            if (string.IsNullOrEmpty(settings.AccountApiToken) || string.IsNullOrEmpty(settings.ApiUrl)) return DotNetReportPermissions.ApplyViewOnly(codePermissions);

            var roles = string.Join(",", settings.CurrentUserRole ?? new List<string>());
            var cacheKey = string.Join("|", settings.AccountApiToken, settings.DataConnectApiToken, settings.UserId, roles, string.Join(",", codePermissions));
            if (PermissionCache.TryGetValue(cacheKey, out var cached) && cached.expires > DateTime.UtcNow) return cached.permissions;

            var permissions = codePermissions;
            try
            {
                using (var client = new HttpClient())
                {
                    client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                    var content = new FormUrlEncodedContent(new[]
                    {
                        new KeyValuePair<string, string>("account", settings.AccountApiToken),
                        new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken),
                        new KeyValuePair<string, string>("clientId", settings.ClientId ?? ""),
                        new KeyValuePair<string, string>("userId", settings.UserId ?? ""),
                        new KeyValuePair<string, string>("userRole", roles),
                        new KeyValuePair<string, string>("userPermissions", string.Join(",", codePermissions))
                    });
                    var response = client.PostAsync(new Uri(settings.ApiUrl + "/ReportApi/GetUserPermissions"), content).Result;
                    if (response.IsSuccessStatusCode)
                    {
                        var result = JsonConvert.DeserializeObject<UserPermissionsResult>(response.Content.ReadAsStringAsync().Result);
                        if (result?.permissions != null) permissions = result.permissions;
                    }
                }
            }
            catch
            {
                // Api not reachable: code permissions only
            }

            permissions = DotNetReportPermissions.ApplyViewOnly(permissions);
            PermissionCache[cacheKey] = (DateTime.UtcNow.AddMinutes(1), permissions);
            return permissions;
        }

        // Stops an admin giving View Only to themselves
        private static bool GivesViewOnlyTo(DotNetReportSettings settings, string postedSettings)
        {
            try
            {
                var grant = Newtonsoft.Json.Linq.JObject.Parse(postedSettings ?? "{}")["permissions"]?[DotNetReportPermissions.ViewOnly];
                if (grant == null) return false;
                var users = grant["users"]?.Select(x => x.ToString()) ?? Enumerable.Empty<string>();
                var roles = grant["roles"]?.Select(x => x.ToString()) ?? Enumerable.Empty<string>();
                return (!string.IsNullOrWhiteSpace(settings.UserId) && users.Contains(settings.UserId, StringComparer.OrdinalIgnoreCase))
                    || (settings.CurrentUserRole ?? new List<string>()).Any(r => roles.Contains(r, StringComparer.OrdinalIgnoreCase));
            }
            catch
            {
                return false;
            }
        }

        private class UserPermissionsResult
        {
            public List<string> permissions { get; set; }
        }

        private static string WithoutDataDrivenSql(string json)
        {
            try
            {
                var node = System.Text.Json.Nodes.JsonNode.Parse(json);
                var root = node is System.Text.Json.Nodes.JsonObject o && o["d"] is System.Text.Json.Nodes.JsonObject d ? d : node as System.Text.Json.Nodes.JsonObject;
                if (root?["result"] is System.Text.Json.Nodes.JsonObject r) root = r;
                if (root?["queries"] is System.Text.Json.Nodes.JsonArray queries)
                {
                    foreach (var q in queries.OfType<System.Text.Json.Nodes.JsonObject>())
                    {
                        foreach (var k in q.Select(kv => kv.Key).Where(k => string.Equals(k, "sqlQuery", StringComparison.OrdinalIgnoreCase)).ToList())
                            q.Remove(k);
                    }
                    return node.ToJsonString();
                }
                return json;
            }
            catch
            {
                return "{\"queries\":[]}";
            }
        }

        private async Task<IActionResult> ExecuteCallReportApi(string method, string model, string userId, DotNetReportSettings settings = null)
        {
            model = DotNetReportHelper.SanitizeReportModelForMethod(method, model);

            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                settings = settings ?? GetSettings();

                var methodName = (method ?? "").Trim();
                // Only plain /ReportApi/Name, so the lists below can't be side-stepped
                if (!System.Text.RegularExpressions.Regex.IsMatch(methodName, "^/ReportApi/[A-Za-z0-9_]+$", System.Text.RegularExpressions.RegexOptions.IgnoreCase))
                {
                    return StatusCode(400, new { result = "Invalid method" });
                }
                if (ServerOnlyApiMethods.Contains(methodName, StringComparer.OrdinalIgnoreCase))
                {
                    return StatusCode(403, new { result = "You are not authorized to perform this action" });
                }
                if (!settings.CanUseAdminMode && AdminOnlyApiMethods.Contains(methodName, StringComparer.OrdinalIgnoreCase))
                {
                    return StatusCode(403, new { result = "You are not authorized to perform this action" });
                }

                if (!settings.CanUseAdminMode && PermissionApiMethods.TryGetValue(methodName, out var requiredPermission)
                    && !GetUserPermissions(settings).Contains(requiredPermission))
                {
                    return StatusCode(403, new { result = "You are not authorized to perform this action" });
                }

                // View Only: run reports, never change anything
                var viewOnly = GetUserPermissions(settings).Contains(DotNetReportPermissions.ViewOnly);
                if (viewOnly && methodName.Equals("/ReportApi/UpdateReportColumnWidth", StringComparison.OrdinalIgnoreCase))
                {
                    return Ok(new { }); // resizing a column while viewing, nothing is saved
                }
                if (viewOnly && DotNetReportPermissions.IsChangeMethod(methodName))
                {
                    return StatusCode(403, new { result = "You have view only access" });
                }

                var keyvalues = new List<KeyValuePair<string, string>>
                {
                    new KeyValuePair<string, string>("account", settings.AccountApiToken),
                    new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken),
                    new KeyValuePair<string, string>("clientId", settings.ClientId),
                    new KeyValuePair<string, string>("userId", settings.UserId),
                    new KeyValuePair<string, string>("userIdForSchedule", settings.UserIdForSchedule),
                    new KeyValuePair<string, string>("userIdForFilter", settings.UserIdForFilter),
                    new KeyValuePair<string, string>("userRole", string.Join(",", settings.CurrentUserRole)),
                    new KeyValuePair<string, string>("dataFilters", JsonSerializer.Serialize(settings.DataFilters)),
                    new KeyValuePair<string, string>("useParameters", DotNetReportHelper.dbtype=="MS SQL" ? "true" : "false"),
                    // so the Api can check permissions
                    new KeyValuePair<string, string>("userPermissions", string.Join(",", settings.Permissions ?? new List<string>())),
                    new KeyValuePair<string, string>("enforcePermissions", "true")
                };

                var data = JsonSerializer.Deserialize<Dictionary<string, dynamic>>(model);
                if (methodName.Equals("/ReportApi/ChangeAccountSettings", StringComparison.OrdinalIgnoreCase)
                    && data.TryGetValue("settings", out var accountSettings) && accountSettings is JsonElement asElement && asElement.ValueKind == JsonValueKind.String)
                {
                    data["settings"] = JsonSerializer.SerializeToElement(WithoutEmailSettings(asElement.GetString()));
                }
                var includeSql = settings.CanUseAdminMode && data.TryGetValue("includeSql", out var incSql)
                    && incSql is JsonElement incEl && incEl.ValueKind == JsonValueKind.True;
                var adminMode = false; var dashboardId = 0; var folderId = 0; var reportId = 0;
                foreach (var key in data.Keys)
                {
                    if (string.Equals(key, "includeSql", StringComparison.OrdinalIgnoreCase)) continue;
                    if (key == "dataConnect" && data[key] is not null)
                    {
                        keyvalues.RemoveAll(kv => kv.Key == "dataConnect");
                    }
                    if (key == "account" && data[key] is not null)
                    {
                        keyvalues.RemoveAll(kv => kv.Key == "account");
                    }
                    // the Api ignores case
                    if (ServerOnlyApiKeys.Contains(key, StringComparer.OrdinalIgnoreCase)) continue;
                    if (string.Equals(key, "adminMode", StringComparison.OrdinalIgnoreCase))
                    {
                        if (settings.CanUseAdminMode && data[key] is JsonElement am
                            && (am.ValueKind == JsonValueKind.True || am.ValueKind == JsonValueKind.False || (am.ValueKind == JsonValueKind.String && bool.TryParse(am.GetString(), out _))))
                        {
                            adminMode = am.ValueKind == JsonValueKind.String ? bool.Parse(am.GetString()) : am.GetBoolean();
                            keyvalues.RemoveAll(kv => kv.Key == "adminMode");
                            keyvalues.Add(new KeyValuePair<string, string>("adminMode", adminMode.ToString()));
                        }
                        continue;
                    }
                    if (viewOnly && string.Equals(key, "SaveReport", StringComparison.OrdinalIgnoreCase))
                    {
                        keyvalues.Add(new KeyValuePair<string, string>(key, "false")); // run without saving
                        continue;
                    }
                    if (data[key] is not null)
                    {
                        keyvalues.Add(new KeyValuePair<string, string>(key, data[key].ToString()));
                    }
                    if (string.Equals(key, "dashboardId", StringComparison.OrdinalIgnoreCase))
                    {
                        dashboardId = ((JsonElement)data[key]).GetInt32();
                    }
                    if (string.Equals(key, "folderId", StringComparison.OrdinalIgnoreCase))
                    {
                        folderId = ((JsonElement)data[key]).GetInt32();
                    }
                    if (string.Equals(key, "reportId", StringComparison.OrdinalIgnoreCase))
                    {
                        reportId = ((JsonElement)data[key]) is var el && el.ValueKind == JsonValueKind.Number
                                        ? el.GetInt32()
                                        : Convert.ToInt32(el.GetString());
                    }
                }

                if ((method ?? "").Trim().Equals("/ReportApi/RunReport", StringComparison.OrdinalIgnoreCase)
                    && data.TryGetValue("SaveReport", out var saveReport) && saveReport is JsonElement sr && sr.ValueKind == JsonValueKind.True)
                {
                    keyvalues.RemoveAll(kv => kv.Key == "userIdForFilter");
                    keyvalues.Add(new KeyValuePair<string, string>("userIdForFilter", ""));
                }

                // the designer edits the report's filters, not the user's own
                if (methodName.Equals("/ReportApi/LoadReport", StringComparison.OrdinalIgnoreCase)
                    && data.TryGetValue("reportFilters", out var reportFilters) && reportFilters is JsonElement rf && rf.ValueKind == JsonValueKind.True)
                {
                    keyvalues.RemoveAll(kv => kv.Key == "userIdForFilter");
                    keyvalues.Add(new KeyValuePair<string, string>("userIdForFilter", ""));
                }

                if (methodName.Equals("/ReportApi/ChangeAccountSettings", StringComparison.OrdinalIgnoreCase)
                    && GivesViewOnlyTo(settings, data.TryGetValue("settings", out var posted) ? posted?.ToString() : null))
                {
                    return StatusCode(400, new { result = "You can't give View Only to yourself or a role you have, you would lose Admin Mode" });
                }

                if (!adminMode)
                {
                    if (dashboardId > 0) await ValidateAccess(userId, dashboardId: dashboardId);
                    if (folderId > 0) await ValidateAccess(userId, folderId: folderId);
                    if (reportId > 0) await ValidateAccess(userId, reportId: reportId);
                }

                var content = new FormUrlEncodedContent(keyvalues);
                var response = await client.PostAsync(new Uri(settings.ApiUrl + methodName), content);
                var stringContent = await response.Content.ReadAsStringAsync();
                if (viewOnly && response.IsSuccessStatusCode) stringContent = DotNetReportPermissions.HideChangeOptions(stringContent);
                if (!includeSql && response.IsSuccessStatusCode && methodName.Equals("/ReportApi/GetDataDrivenQueries", StringComparison.OrdinalIgnoreCase))
                {
                    stringContent = WithoutDataDrivenSql(stringContent);
                }

                // Permission grants may have just changed
                if (response.IsSuccessStatusCode && methodName.Equals("/ReportApi/ChangeAccountSettings", StringComparison.OrdinalIgnoreCase))
                {
                    ClearPermissionCache();
                }

                Response.StatusCode = (int)response.StatusCode;
                var result = JsonSerializer.Deserialize<dynamic>(stringContent);
                if (stringContent == "\"\"") result = new { };
                return Response.StatusCode == 200 ? Ok(result) : BadRequest(result);
            }
        }

    public class RunReportParameters
        {
            public string reportSql { get; set; }
            public string connectKey { get; set; }
            public string reportType { get; set; }
            public int pageNumber { get; set; }
            public int pageSize { get; set; }
            public string sortBy { get; set; }
            public bool desc { get; set; }
            public string ReportSeries { get; set; }

            public string pivotColumn { get; set; }
            public string pivotFunction { get; set; }
            public string reportData { get; set; }
            public bool SubTotalMode { get; set; }
            public bool useAltPivot { get; set; }
            public bool adminmode { get; set; }
            public bool includeColumnTotal { get; set; }
        }

        [HttpGet]
        public IActionResult GetDataFilterKeys()
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode)
                return Ok(new string[0]);

            var keys = new List<string>();
            if (settings.DataFilters != null)
            {
                try
                {
                    var dict = JsonConvert.DeserializeObject<Dictionary<string, object>>(
                        JsonConvert.SerializeObject(settings.DataFilters));
                    if (dict != null) keys = new List<string>(dict.Keys);
                }
                catch { }
            }
            return Ok(keys);
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> RunReport(RunReportParameters data)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode) data.adminmode = false;
            var firstSql = (data.reportSql ?? "").Split(new string[] { "%2C", "," }, StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? "";
            await ValidateAccess(settings.UserId, HttpUtility.HtmlDecode(firstSql), adminMode: data.adminmode);
            DotNetReportHelper.CurrentDataFilters = JsonSerializer.Serialize(settings.DataFilters ?? new { });

            return await ExecuteRunReport(data, data.adminmode || GetUserPermissions(settings).Contains(DotNetReportPermissions.ViewSql));
        }

        // Matrix report: runs the grouped query and any subtotal level queries, then builds the row x column matrix
        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> RunMatrixReport([FromBody] MatrixRunParameters data)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode) data.adminmode = false;
            var showSql = data.adminmode || GetUserPermissions(settings).Contains(DotNetReportPermissions.ViewSql);
            DotNetReportHelper.CurrentDataFilters = JsonSerializer.Serialize(settings.DataFilters ?? new { });

            MatrixResultModel result;
            try
            {
                async Task<DotNetReportResultModel> Run(string reportSql)
                {
                    await ValidateAccess(settings.UserId, HttpUtility.HtmlDecode(reportSql ?? ""), adminMode: data.adminmode);
                    var response = await ExecuteRunReport(new RunReportParameters
                    {
                        reportSql = reportSql,
                        connectKey = data.connectKey,
                        reportType = "Matrix",
                        pageNumber = 1,
                        pageSize = MatrixBuilder.MaxSourceRows,
                        sortBy = "",
                        adminmode = data.adminmode
                    }, showSql) as JsonResult;
                    var model = response?.Value as DotNetReportResultModel;
                    if (model == null || model.HasError) throw new Exception(model?.Exception ?? "The report could not be run");
                    return model;
                }

                var main = await Run(data.reportSql);
                var levels = new Dictionary<(int rows, int cols), DotNetReportDataModel>();
                foreach (var level in data.levels ?? new List<MatrixLevelSql>())
                {
                    levels[(level.rows, level.cols)] = (await Run(level.sql)).ReportData;
                }

                result = MatrixBuilder.Build(main.ReportData, data.rowCount, data.colCount, data.valueAggregates ?? new List<string>(), levels);
                result.ReportSql = main.ReportSql;
                if ((main.Pager?.TotalRecords ?? 0) > MatrixBuilder.MaxSourceRows)
                {
                    result.Truncated = true;
                    result.Message = $"Only the first {MatrixBuilder.MaxSourceRows:N0} groups are shown. Add a filter or use fewer fields in Rows and Columns.";
                }
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine($"[RunMatrixReport] {ex}");
                result = new MatrixResultModel { HasError = true, Exception = showSql ? ex.Message : "The report could not be run." };
            }
            return new JsonResult(result, new JsonSerializerOptions() { PropertyNamingPolicy = null });
        }

        [HttpPost]
        [AllowAnonymous]
        public async Task<IActionResult> RunReportUnAuth([FromQuery] string exportId, [FromBody] RunReportParameters data)
        {
            var sessionSettings = ExportSessionStore.Get(exportId)?.Settings;
            if (sessionSettings == null)
                return Unauthorized();
            if (!sessionSettings.CanUseAdminMode) data.adminmode = false;
            DotNetReportHelper.CurrentDataFilters = JsonSerializer.Serialize(sessionSettings.DataFilters ?? new { });
            return await ExecuteRunReport(data, data.adminmode);
        }

        [HttpPost]
        [AllowAnonymous]
        public async Task<IActionResult> RunReportApiUnAuth([FromQuery] string exportId, [FromBody] DotNetReportApiCall data)
        {
            var session = ExportSessionStore.Get(exportId);
            if (session == null)
                return Unauthorized();
            // Use GetSettings() so tokens come from StaticConfig (appsettings.dotnetreport.json),
            // then restore the user context that was saved at print time.
            var exportSettings = session.Settings;
            var settings = GetSettings();
            settings.ClientId = exportSettings.ClientId;
            settings.UserId = exportSettings.UserId;
            settings.UserName = exportSettings.UserName;
            settings.UserIdForFilter = exportSettings.UserIdForFilter;
            settings.UserIdForSchedule = exportSettings.UserIdForSchedule;
            settings.CurrentUserRole = exportSettings.CurrentUserRole;
            settings.DataFilters = exportSettings.DataFilters;
            settings.CanUseAdminMode = true;
            DotNetReportHelper.CurrentDataFilters = JsonSerializer.Serialize(settings.DataFilters ?? new { });
            return await ExecuteCallReportApi(data.Method, JsonSerializer.Serialize(data), data.userId, settings);
        }

        // returns the report's own SQL for the column the grid asked to sort by, or "" if it isn't one
        private static string GetReportSortField(string sortBy, List<string> sqlFields)
        {
            var sort = sortBy.Trim();
            foreach (var field in sqlFields)
            {
                var asPos = field.LastIndexOf(" AS ", StringComparison.Ordinal);
                var expr = (asPos >= 0 ? field.Substring(0, asPos) : field).Trim().Replace("__jsonc__", "");
                var alias = asPos >= 0 ? field.Substring(asPos + 4).Trim() : "";
                if (sort == expr) return expr;
                if (alias != "" && (sort == alias || sort == alias.Trim('[', ']', '`', '"'))) return alias;
            }
            return "";
        }

        // SQL only for Admin Mode or View SQL
        private async Task<IActionResult> ExecuteRunReport(RunReportParameters data, bool showSql = false)
        {
            string reportSql = data.reportSql;
            string connectKey = data.connectKey;
            string reportType = data.reportType;
            int pageNumber = data.pageNumber;
            int pageSize = data.pageSize;
            string sortBy = data.sortBy;
            bool desc = data.desc;
            string reportSeries = data.ReportSeries;
            string pivotColumn = data.pivotColumn;
            string pivotFunction = data.pivotFunction;
            string reportData = data.reportData;
            bool subtotalMode = data.SubTotalMode;
            bool includeColumnTotal = data.includeColumnTotal;
            bool adminmode = data.adminmode;
            var sql = "";
            var sqlCount = "";
            int totalRecords = 0;
            var useAltPivot = data.useAltPivot;
            var qry = new SqlQuery();

            var connect = DotNetReportHelper.GetConnection();
            var dbConfig = DotNetReportHelper.GetDbConnectionSettings(connect.AccountApiKey, connect.DatabaseApiKey);
            if (dbConfig == null)
            {
                throw new Exception("Data Connection settings not found");
            }

            var dbtype = dbConfig["DatabaseType"].ToString();
            string connectionString = dbConfig["ConnectionString"].ToString();
            IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(dbtype);

            try
            {
                if (string.IsNullOrEmpty(reportSql))
                {
                    throw new Exception("Query not found");
                }
                var allSqls = reportSql.Split(new string[] { "%2C", "," }, StringSplitOptions.RemoveEmptyEntries);
                var dtPaged = new DataTable();
                var dtCols = 0;
                bool hasTop = false;
                List<string> fields = new List<string>();
                List<string> sqlFields = new List<string>();
                for (int i = 0; i < allSqls.Length; i++)
                {
                    sql = DotNetReportHelper.Decrypt(HttpUtility.HtmlDecode(allSqls[i]));
                    if (sql.StartsWith("{\"sql\""))
                    {
                        qry = JsonSerializer.Deserialize<SqlQuery>(sql);
                        sql = qry.sql;
                        if (!string.IsNullOrEmpty(qry.dbType)) DotNetReportHelper.dbtype = qry.dbType;
                    }
                    if (!sql.StartsWith("EXEC") && !sql.StartsWith("CALL"))
                    {
                        sqlFields = DotNetReportHelper.SplitSqlColumns(sql, DotNetReportHelper.dbtype);
                        bool hasDistinct = Regex.IsMatch(sql, @"^\s*SELECT\s+(TOP\s+\d+\s+)?DISTINCT\b", RegexOptions.IgnoreCase);

                        sqlCount = DotNetReportHelper.GetCountSql(sql, sqlFields);

                        // sortBy is posted by the browser, so it can only name one of the report's own columns
                        if (!String.IsNullOrEmpty(sortBy))
                        {
                            sortBy = GetReportSortField(sortBy, sqlFields);
                        }

                        if (!String.IsNullOrEmpty(sortBy))
                        {
                            if (sortBy.StartsWith("DATENAME(MONTH, "))
                            {
                                sortBy = sortBy.Replace("DATENAME(MONTH, ", "MONTH(");
                            }
                            if (sortBy.StartsWith("MONTH(") && sortBy.Contains(")) +") && sql.Contains("Group By"))
                            {
                                sortBy = sortBy.Replace("MONTH(", "CONVERT(VARCHAR(3), DATENAME(MONTH, ");
                            }
                            if (sortBy.StartsWith("CONCAT(DATE_FORMAT(") || sortBy.StartsWith("DATE_FORMAT("))
                            {
                                var match = System.Text.RegularExpressions.Regex.Match(sortBy, @"`[^`]+`\.`[^`]+`");
                                if (match.Success)
                                    sortBy = $"MIN({match.Value})";
                            }

                            // Month/Year columns are text ("Apr 2026", "04/2026"), so sort them by the underlying date instead
                            var sortParts = new List<string> { sortBy };
                            var monthYear = Regex.Match(sortBy, @"^CONVERT\(VARCHAR\(3\),\s*DATENAME\(MONTH,\s*(?<col>.+?)\)\)\s*\+\s*' '\s*\+\s*CONVERT\(VARCHAR\(4\),\s*YEAR\(\k<col>\)\)\s*$");
                            if (monthYear.Success)
                            {
                                var col = monthYear.Groups["col"].Value;
                                sortParts = new List<string> { $"YEAR({col})", $"MONTH({col})" };
                            }
                            var monthYearText = Regex.Match(sortBy, @"^(TO_CHAR|VARCHAR_FORMAT)\((?<col>.+?),\s*'MM/YYYY'\)\s*$");
                            if (monthYearText.Success)
                            {
                                var col = monthYearText.Groups["col"].Value;
                                sortParts = new List<string> { sql.Contains("Group By") ? $"MIN({col})" : col };
                            }
                            var orderBy = string.Join(", ", sortParts.Select(x => x + (desc ? " DESC" : "")));

                            if (!sql.Contains("ORDER BY"))
                            {
                                sql = sql + "ORDER BY " + orderBy;
                            }
                            else
                            {
                                sql = sql.Substring(0, sql.IndexOf("ORDER BY")) + "ORDER BY " + orderBy;
                            }
                        }

                        if (!sql.Contains("ORDER BY"))
                        {
                            if (DotNetReportHelper.dbtype == "MS SQL")
                                sql += $" ORDER BY {(hasDistinct ? "1" : "NEWID()")} ";
                            else if (DotNetReportHelper.dbtype == "PostgreSQL")
                                sql += $" ORDER BY {(hasDistinct ? "1" : "RANDOM()")} ";
                            else if (DotNetReportHelper.dbtype == "MySql")
                                sql += $" ORDER BY {(hasDistinct ? "1" : "RAND()")} ";
                            else if (DotNetReportHelper.dbtype == "Oracle")
                                sql += $" ORDER BY {(hasDistinct ? "1" : "DBMS_RANDOM.VALUE")} ";
                            else
                                sql += " ORDER BY 1 ";
                        }
                        hasTop = sql.IndexOf(" TOP ", StringComparison.OrdinalIgnoreCase) >= 0;
                        if (!hasTop && string.IsNullOrEmpty(pivotColumn))
                        {
                            if (DotNetReportHelper.dbtype == "PostgreSQL" || DotNetReportHelper.dbtype == "MySql")
                            {
                                sql += $" LIMIT {pageSize} OFFSET {(pageNumber - 1) * pageSize}";
                            }
                            else if (DotNetReportHelper.dbtype == "Oracle")
                            {
                                sql += $" OFFSET {(pageNumber - 1) * pageSize} ROWS FETCH NEXT {pageSize} ROWS ONLY";
                            }
                            else
                            {
                                sql += $" OFFSET {(pageNumber - 1) * pageSize} ROWS FETCH NEXT {pageSize} ROWS ONLY";
                            }
                        }
                       
                        if (sql.Contains("__jsonc__"))
                            sql = sql.Replace("__jsonc__", "");

                        sql = sql.Replace("{FROM}", "FROM");
                    }
                    // Execute sql                    
                    var dtPagedRun = new DataTable();

                    if (!string.IsNullOrEmpty(pivotColumn) && !useAltPivot)
                    {
                        sql = sql.Remove(sql.IndexOf("SELECT "), "SELECT ".Length).Insert(sql.IndexOf("SELECT "), "SELECT TOP 1 ");
                    }
                    else
                    {
                        totalRecords = databaseConnection.GetTotalRecords(connectionString, sqlCount, sql, qry.parameters);
                    }

                    dtPagedRun = databaseConnection.ExecuteQuery(connectionString, sql, qry.parameters);
                    dtPagedRun = await DotNetReportHelper.ExecuteCustomFunction(dtPagedRun, sql);

                    if (sql.StartsWith("EXEC") || sql.StartsWith("CALL"))
                    {
                        totalRecords = dtPagedRun.Rows.Count;
                        if (dtPagedRun.Rows.Count > 0)
                            dtPagedRun = dtPagedRun.AsEnumerable().Skip((pageNumber - 1) * pageSize).Take(pageSize).CopyToDataTable();
                    }
                    if (!sqlFields.Any())
                    {
                        foreach (DataColumn c in dtPagedRun.Columns) { sqlFields.Add($"{c.ColumnName} AS {c.ColumnName}"); }
                    }

                    string[] series = { };
                    if (i == 0)
                    {
                        fields.AddRange(sqlFields);

                        if (!string.IsNullOrEmpty(pivotColumn))
                        {
                            var keywordsToExclude = new[] { "Count", "Sum", "Max", "Avg" };
                            if (!useAltPivot)
                            {
                                var pd = await DotNetReportHelper.GetPivotTable(databaseConnection, connectionString, dtPagedRun, sql, sqlFields, reportData, pivotColumn, pivotFunction, pageNumber, pageSize, sortBy, desc, false, includeColumnTotal, subtotalMode, parameters: qry.parameters);
                                dtPagedRun = pd.dt;
                                if (!string.IsNullOrEmpty(pd.sql)) sql = pd.sql;
                                totalRecords = pd.totalRecords;

                                // Extract original aliases from SQL fields
                                var sqlAliases = fields
                                    .Select(f =>
                                    {
                                        var parts = f.Split(new[] { " AS " }, StringSplitOptions.RemoveEmptyEntries);
                                        return parts.Length == 2 ? parts[1].Trim().Trim('[', ']') : "";
                                    })
                                    .Where(a => !string.IsNullOrWhiteSpace(a))
                                    .ToList();

                                // Now map DataTable columns back to SQL aliases
                                var mapped = dtPagedRun.Columns.Cast<DataColumn>()
                                    .Select(col =>
                                    {
                                        var colName = col.ColumnName;
                                        var lastPart = colName.Contains("|")
                                            ? colName.Substring(colName.LastIndexOf("|") + 1)
                                            : colName;

                                        return sqlAliases.Contains(lastPart)
                                            ? fields.First(f => f.EndsWith($"[{lastPart}]"))
                                            : $"__ AS [{colName}]";
                                    })
                                    .ToList();

                                fields = mapped;

                            }
                            else
                            {
                                reportData = reportData.Replace("\"DrillDownRowUsePlaceholders\":false", $"\"DrillDownRowUsePlaceholders\":true");
                                var ds = await DotNetReportHelper.GetDrillDownData(databaseConnection, connectionString, dtPagedRun, sqlFields, reportData, qry.parameters);
                                dtPagedRun = DotNetReportHelper.PushDatasetIntoDataTable(dtPagedRun, ds, pivotColumn, pivotFunction, reportData);
                                if (subtotalMode)
                                {
                                    var columnorder = DotNetReportHelper.GetuseAltPivotColumnOrder(reportData);
                                    dtPagedRun = DotNetReportHelper.ReorderDataTableColumns(dtPagedRun, columnorder);
                                }
                                fields = fields
                                .Where(field => !keywordsToExclude.Any(keyword => field.Contains(keyword)))  // Filter fields to exclude unwanted keywords
                                .ToList();
                                fields.AddRange(dtPagedRun.Columns.Cast<DataColumn>().Skip(fields.Count).Select(x => $"__ AS {x.ColumnName}").ToList());
                            }
                            
                        }

                        dtPaged = dtPagedRun;
                        dtCols = dtPagedRun.Columns.Count;
                    }
                    else if (i > 0)
                    {
                        // merge in to dt
                        if (!string.IsNullOrEmpty(reportSeries))
                            series = reportSeries.Split(new string[] { "%2C", "," }, StringSplitOptions.RemoveEmptyEntries);

                        var j = 1;
                        while (j < dtPagedRun.Columns.Count)
                        {
                            var col = dtPagedRun.Columns[j++];
                            dtPaged.Columns.Add($"{col.ColumnName} ({series[i - 1]})", col.DataType);
                            fields.Add(sqlFields[j - 1]);
                        }

                        foreach (DataRow dr in dtPagedRun.Rows)
                        {
                            DataRow match = dtPaged.AsEnumerable().FirstOrDefault(drun => Convert.ToString(drun[0]) == Convert.ToString(dr[0]));
                            if (fields[0].ToUpper().StartsWith("CONVERT(VARCHAR(10)")) // group by day
                            {
                                match = dtPaged.AsEnumerable().Where(r => !string.IsNullOrEmpty(r.Field<string>(0)) && !string.IsNullOrEmpty((string)dr[0]) && Convert.ToDateTime(r.Field<string>(0)).Day == Convert.ToDateTime((string)dr[0]).Day).FirstOrDefault();
                            }
                            if (match != null)
                            {
                                // If a matching row is found, merge the data
                                j = 1;
                                while (j < dtPagedRun.Columns.Count)
                                {
                                    match[j + i + dtCols - 2] = dr[j];
                                    j++;
                                }
                            }
                            else
                            {
                                // If no matching row is found, add the entire row from dtPagedRun
                                DataRow newRow = dtPaged.NewRow();
                                newRow[0] = dr[0]; // Set the first column with the non-matching value

                                // Set the values from dtPagedRun into the new row, offset by the correct index
                                j = 1;
                                while (j < dtPagedRun.Columns.Count)
                                {
                                    newRow[j + i + dtCols - 2] = dr[j];
                                    j++;
                                }

                                // Set the rest of the values in newRow to DBNull.Value or some default value
                                for (int k = 1; k < i + dtCols - 2; k++)
                                {
                                    newRow[k] = DBNull.Value;
                                }

                                dtPaged.Rows.Add(newRow);
                            }
                        }
                    }
                }

                if (string.IsNullOrEmpty(pivotColumn)) sql = DotNetReportHelper.Decrypt(HttpUtility.HtmlDecode(allSqls[0]));

                if (dtPaged.Rows.Count > pageSize)
                {
                    dtPaged = dtPaged.AsEnumerable().Skip((pageNumber - 1) * pageSize).Take(pageSize).CopyToDataTable();
                }
                if (hasTop && string.IsNullOrEmpty(pivotColumn))
                {
                    var match = Regex.Match(sql, @"TOP\s+(\d+)", RegexOptions.IgnoreCase);
                    if (match.Success)
                    {
                        totalRecords = int.Parse(match.Groups[1].Value);
                    }
                }
                var model = new DotNetReportResultModel
                {
                    ReportData = DotNetReportHelper.DataTableToDotNetReportDataModel(dtPaged, fields),
                    //Warnings = GetWarnings(sql),
                    ReportSql = showSql ? sql : " ",
                    ReportDebug = Request.Host.Host.Contains("localhost"),
                    Pager = new DotNetReportPagerModel
                    {
                        CurrentPage = pageNumber,
                        PageSize = pageSize,
                        TotalRecords = totalRecords,
                        TotalPages = (int)(totalRecords == pageSize ? (totalRecords / pageSize) : (totalRecords / pageSize) + 1)
                    }
                };

                return new JsonResult(model, new JsonSerializerOptions() { PropertyNamingPolicy = null });

            }

            catch (Exception ex)
            {
                Console.Error.WriteLine($"[RunReport] {ex}");
                var model = new DotNetReportResultModel
                {
                    ReportData = new DotNetReportDataModel(),
                    ReportSql = showSql ? sql : " ",
                    HasError = true,
                    Exception = showSql ? ex.Message : "The report could not be run.",
                    ReportDebug = Request.Host.Host.Contains("localhost"),
                };

                return new JsonResult(model, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
        }

        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> RunReportLinkUnAuth(int reportId, int? filterId = null, string filterValue = "", bool adminMode = false, string exportId = "")
        {
            var model = new DotNetReportModel();
            var session = ExportSessionStore.Get(exportId);
            if (session == null)
                return Unauthorized();
            // Use GetSettings() so tokens come from StaticConfig (appsettings.dotnetreport.json),
            // then restore the user context that was saved at print time.
            var exportSettings = session.Settings;
            var settings = GetSettings();
            settings.ClientId = exportSettings.ClientId;
            settings.UserId = exportSettings.UserId;
            settings.UserName = exportSettings.UserName;
            settings.UserIdForFilter = exportSettings.UserIdForFilter;
            settings.UserIdForSchedule = exportSettings.UserIdForSchedule;
            settings.CurrentUserRole = exportSettings.CurrentUserRole;
            settings.DataFilters = exportSettings.DataFilters;
            settings.CanUseAdminMode = exportSettings.CanUseAdminMode;
            if (!settings.CanUseAdminMode) adminMode = false;
            DotNetReportHelper.CurrentDataFilters = JsonSerializer.Serialize(settings.DataFilters ?? new { });

            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                var content = new FormUrlEncodedContent(new[]
                {
                    new KeyValuePair<string, string>("account", settings.AccountApiToken),
                    new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken),
                    new KeyValuePair<string, string>("clientId", settings.ClientId),
                    new KeyValuePair<string, string>("userId", settings.UserId),
                    new KeyValuePair<string, string>("userRole", String.Join(",", settings.CurrentUserRole)),
                    new KeyValuePair<string, string>("reportId", reportId.ToString()),
                    new KeyValuePair<string, string>("filterId", filterId.HasValue ? filterId.ToString() : ""),
                    new KeyValuePair<string, string>("filterValue", filterValue.ToString()),
                    new KeyValuePair<string, string>("adminMode", adminMode.ToString()),
                    new KeyValuePair<string, string>("dataFilters", JsonSerializer.Serialize(settings.DataFilters)),
                    new KeyValuePair<string, string>("useParameters", DotNetReportHelper.dbtype=="MS SQL" ? "true" : "false")
                });

                var response = await client.PostAsync(new Uri(settings.ApiUrl + $"/ReportApi/RunLinkedReport"), content);
                var stringContent = await response.Content.ReadAsStringAsync();

                model = JsonSerializer.Deserialize<DotNetReportModel>(stringContent);

            }

            return new JsonResult(model, new JsonSerializerOptions() { PropertyNamingPolicy = null });
        }

        [HttpGet]
        public async Task<IActionResult> RunReportLink(int reportId, int? filterId = null, string filterValue = "", bool adminMode = false)
        {
            var model = new DotNetReportModel();
            var settings = GetSettings();
            if (!settings.CanUseAdminMode) adminMode = false;
            await ValidateAccess(settings.UserId, reportId: reportId, adminMode: adminMode);

            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                var content = new FormUrlEncodedContent(new[]
                {
                    new KeyValuePair<string, string>("account", settings.AccountApiToken),
                    new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken),
                    new KeyValuePair<string, string>("clientId", settings.ClientId),
                    new KeyValuePair<string, string>("userId", settings.UserId),
                    new KeyValuePair<string, string>("userRole", String.Join(",", settings.CurrentUserRole)),
                    new KeyValuePair<string, string>("reportId", reportId.ToString()),
                    new KeyValuePair<string, string>("filterId", filterId.HasValue ? filterId.ToString() : ""),
                    new KeyValuePair<string, string>("filterValue", filterValue.ToString()),
                    new KeyValuePair<string, string>("adminMode", adminMode.ToString()),
                    new KeyValuePair<string, string>("dataFilters", JsonSerializer.Serialize(settings.DataFilters)),
                    new KeyValuePair<string, string>("useParameters", DotNetReportHelper.dbtype=="MS SQL" ? "true" : "false")
                });

                var response = await client.PostAsync(new Uri(settings.ApiUrl + $"/ReportApi/RunLinkedReport"), content);
                var stringContent = await response.Content.ReadAsStringAsync();

                model = JsonSerializer.Deserialize<DotNetReportModel>(stringContent); 

            }

            return new JsonResult(model, new JsonSerializerOptions() { PropertyNamingPolicy = null });
        }
        private async Task<string> ResolveLinkedReportTemplate(int reportId, int filterId, bool adminMode = false)
        {
            var settings = GetSettings();
            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                var content = new FormUrlEncodedContent(new[]
                {
            new KeyValuePair<string, string>("account", settings.AccountApiToken),
            new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken),
            new KeyValuePair<string, string>("clientId", settings.ClientId),
            new KeyValuePair<string, string>("userId", settings.UserId),
            new KeyValuePair<string, string>("userRole", String.Join(",", settings.CurrentUserRole)),
            new KeyValuePair<string, string>("reportId", reportId.ToString()),
            new KeyValuePair<string, string>("filterId", filterId.ToString()),
            new KeyValuePair<string, string>("filterValue", ReportConstants.SubReportValueToken), // placeholder, not a real value
            new KeyValuePair<string, string>("adminMode", adminMode.ToString()),
            new KeyValuePair<string, string>("dataFilters", JsonSerializer.Serialize(settings.DataFilters)),
            new KeyValuePair<string, string>("useParameters", DotNetReportHelper.dbtype == "MS SQL" ? "true" : "false")
        });
                var response = await client.PostAsync(new Uri(settings.ApiUrl + "/ReportApi/RunLinkedReport"), content);
                var stringContent = await response.Content.ReadAsStringAsync();
                var model = JsonSerializer.Deserialize<DotNetReportModel>(stringContent);
                model.ReportSql = DotNetReportHelper.Decrypt(model.ReportSql.ToString());
                return (model?.ReportSql);
            }
        }
        [HttpGet]
        public async Task<IActionResult> GetDashboards(bool adminMode = false)
        {
            try
            {
                var model = await GetDashboardsData(adminMode);
                return Ok(model);
            }
            catch (HttpRequestException ex) when (ex.StatusCode == null)
            {
                return ApiUnavailable();
            }
        }


        [HttpGet]
        public async Task<IActionResult> LoadSavedDashboard(int? id = null, bool adminMode = false)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode) adminMode = false;
            var model = new List<DotNetDasboardReportModel>();
            var dashboards = (await GetDashboardsData(adminMode));
            if (!id.HasValue && dashboards.Count > 0)
            {
                id = ((dynamic)dashboards.First()).Id;
            }

            ValidateAccess("", "", dashboardId: id.GetValueOrDefault());
            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                var content = new FormUrlEncodedContent(new[]
                {
                    new KeyValuePair<string, string>("account", settings.AccountApiToken),
                    new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken),
                    new KeyValuePair<string, string>("clientId", settings.ClientId),
                    new KeyValuePair<string, string>("userId", settings.UserId),
                    new KeyValuePair<string, string>("userRole", String.Join(",", settings.CurrentUserRole)),
                    new KeyValuePair<string, string>("id", id.HasValue ? id.Value.ToString() : "0"),
                    new KeyValuePair<string, string>("adminMode", adminMode.ToString()),
                    new KeyValuePair<string, string>("dataFilters", JsonSerializer.Serialize(settings.DataFilters))
                });

                var response = await client.PostAsync(new Uri(settings.ApiUrl + $"/ReportApi/LoadDashboardData"), content);
                var stringContent = await response.Content.ReadAsStringAsync();

                model = JsonSerializer.Deserialize<List<DotNetDasboardReportModel>>(stringContent);
            }

            return new JsonResult(model, new JsonSerializerOptions() { PropertyNamingPolicy = null });
        }

        /// <summary>
        /// Re-fetches users and all-roles from the remote API and writes them back into session.
        /// Called on requests where the session may have been cleared (e.g., app restart) but the
        /// auth cookie is still valid. Safe to call every request — exits immediately when session
        /// already has data. Any errors are swallowed so they never break the page load.
        /// </summary>
        private async Task EnsureSessionAsync()
        {
            // Session already populated — nothing to do.
            if (SessionHelper.GetUserRoles(HttpContext)?.Any() == true &&
                SessionHelper.GetUsers(HttpContext)?.Any() == true)
                return;

            var tokenConfig = DotNetReportHelper.StaticConfig;
            var accountKey = tokenConfig.GetValue<string>("dotNetReport:accountApiToken");
            var apiBaseUrl = tokenConfig.GetValue<string>("dotNetReport:accountApiUrl")
                             ?? _configuration.GetValue<string>("dotNetReport:accountapiurl");

            if (string.IsNullOrEmpty(accountKey) || string.IsNullOrEmpty(apiBaseUrl))
                return;

            try
            {
                using var client = new HttpClient();
                var content = new FormUrlEncodedContent(new[]
                {
                    new KeyValuePair<string, string>("account", accountKey)
                });
                var response = await client.PostAsync(apiBaseUrl + "/DotnetUserRoles/LoadUsers", content);
                if (!response.IsSuccessStatusCode) return;

                var json = await response.Content.ReadAsStringAsync();
                var apiResult = JsonConvert.DeserializeObject<ApiResult<List<UserViewModel>>>(json);
                if (apiResult?.Success == true && apiResult.data != null)
                {
                    SessionHelper.SetUsers(HttpContext, apiResult.data);

                    var allRoles = apiResult.data
                        .SelectMany(u => u.Roles.Select(r => r.RoleName))
                        .Where(r => !string.IsNullOrEmpty(r))
                        .Distinct()
                        .ToList();
                    if (allRoles.Any())
                        SessionHelper.SetUserRoles(HttpContext, allRoles);
                }
            }
            catch { /* Non-fatal: GetSettings() will fall back to claims-based roles */ }
        }

        private async Task<dynamic> GetDashboardsData(bool adminMode = false)
        {
            await EnsureSessionAsync();
            var settings = GetSettings();
            if (string.IsNullOrEmpty(settings.AccountApiToken))
            {
                return new { noAccount = true };
            }
            if (!settings.CanUseAdminMode) adminMode = false;

            using (var client = new HttpClient())
            {
                client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                var content = new FormUrlEncodedContent(new[]
                {
                    new KeyValuePair<string, string>("account", settings.AccountApiToken),
                    new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken),
                    new KeyValuePair<string, string>("clientId", settings.ClientId),
                    new KeyValuePair<string, string>("userId", settings.UserId),
                    new KeyValuePair<string, string>("userRole", String.Join(",", settings.CurrentUserRole)),
                    new KeyValuePair<string, string>("adminMode", adminMode.ToString()),
                });

                var response = await client.PostAsync(new Uri(settings.ApiUrl + $"/ReportApi/GetDashboards"), content);
                var stringContent = await response.Content.ReadAsStringAsync();
                if (GetUserPermissions(settings).Contains(DotNetReportPermissions.ViewOnly)) stringContent = DotNetReportPermissions.HideChangeOptions(stringContent);

                var model = JsonSerializer.Deserialize<dynamic>(stringContent);
                return model;
            }
        }

        public class AccountUsersResult
        {
            public string userSource { get; set; } = "code";
            public string clientIdLabel { get; set; }
            public List<AccountUserItem> users { get; set; } = new List<AccountUserItem>();
            public List<AccountListItem> roles { get; set; } = new List<AccountListItem>();
            public List<AccountListItem> clientIds { get; set; } = new List<AccountListItem>();
        }

        public class AccountListItem
        {
            public string id { get; set; }
            public string text { get; set; }
        }

        public class AccountUserItem : AccountListItem
        {
            public string email { get; set; }
            public string name { get; set; }
            public bool isPrimary { get; set; }
            public List<string> roles { get; set; } = new List<string>();
            public List<string> clientIds { get; set; } = new List<string>();
        }

        private AccountUsersResult GetManagedUsersAndRoles(DotNetReportSettings settings)
        {
            var result = GetManagedUsersAndRoles(settings, null);
            if (result?.userSource != "sso") return result;
            var managed = GetManagedUsersAndRoles(settings, "portal");
            if (managed != null) managed.userSource = "sso";
            return managed ?? result;
        }

        private AccountUsersResult GetManagedUsersAndRoles(DotNetReportSettings settings, string source)
        {
            if (string.IsNullOrEmpty(settings.AccountApiToken)) return null;

            try
            {
                using (var client = new HttpClient())
                {
                    client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                    var content = new FormUrlEncodedContent(new[]
                    {
                        new KeyValuePair<string, string>("account", settings.AccountApiToken),
                        new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken),
                        new KeyValuePair<string, string>("source", source ?? ""),
                        new KeyValuePair<string, string>("clientId", settings.ClientId ?? ""),
                        new KeyValuePair<string, string>("userId", settings.UserId ?? ""),
                        new KeyValuePair<string, string>("adminMode", settings.CanUseAdminMode ? "true" : "false"),
                        new KeyValuePair<string, string>("enforcePermissions", "true")
                    });
                    var response = client.PostAsync(new Uri(settings.ApiUrl + "/ReportApi/GetAccountUsersAndRoles"), content).Result;
                    if (!response.IsSuccessStatusCode) return null;

                    var json = response.Content.ReadAsStringAsync().Result;
                    return JsonConvert.DeserializeObject<AccountUsersResult>(json);
                }
            }
            catch
            {
                return null;
            }
        }

        /// <summary>
        /// SQL Query source: runs the saved Users / UserRoles / Clients query 
        /// </summary>
        private async Task<List<AccountListItem>> GetSqlSourceList(DotNetReportSettings settings, string queryType)
        {
            var items = new List<AccountListItem>();
            try
            {
                using (var client = new HttpClient())
                {
                    client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                    var listUrl = settings.ApiUrl + "/ReportApi/GetDataDrivenQueries"
                        + "?account=" + settings.AccountApiToken
                        + "&dataConnect=" + settings.DataConnectApiToken
                        + "&includeGlobal=true&queryType=" + WebUtility.UrlEncode(queryType);
                    var listResponse = await client.GetAsync(new Uri(listUrl));
                    if (!listResponse.IsSuccessStatusCode) return items;
                    dynamic list = JsonConvert.DeserializeObject<dynamic>(await listResponse.Content.ReadAsStringAsync());
                    int? id = list?.queries?[0]?.id;
                    if (!id.HasValue) return items;

                    var sqlUrl = settings.ApiUrl + "/ReportApi/GetDataDrivenQuerySql"
                        + "?account=" + settings.AccountApiToken
                        + "&dataConnect=" + settings.DataConnectApiToken
                        + "&id=" + id.Value
                        + "&clientId=" + settings.ClientId
                        + "&userId=" + settings.UserId
                        + "&dataFilters=" + WebUtility.UrlEncode(DotNetReportHelper.CurrentDataFilters);
                    var sqlResponse = await client.GetAsync(new Uri(sqlUrl));
                    if (!sqlResponse.IsSuccessStatusCode) return items;
                    dynamic result = JsonConvert.DeserializeObject<dynamic>(await sqlResponse.Content.ReadAsStringAsync());
                    string encryptedSql = result?.sql;
                    string connectKey = result?.connectKey;
                    if (string.IsNullOrEmpty(encryptedSql)) return items;

                    var rows = await DotNetReportHelper.GetDataDrivenQueryRows(encryptedSql, connectKey);
                    if (rows == null || rows.Columns.Count == 0) return items;

                    var columns = rows.Columns.Cast<System.Data.DataColumn>().ToList();
                    var idColumn = columns.FirstOrDefault(c => string.Equals(c.ColumnName, "id", StringComparison.OrdinalIgnoreCase)) ?? columns[0];
                    var textColumn = columns.FirstOrDefault(c => string.Equals(c.ColumnName, "text", StringComparison.OrdinalIgnoreCase))
                        ?? (columns.Count > 1 ? columns[1] : columns[0]);

                    foreach (System.Data.DataRow row in rows.Rows)
                    {
                        var itemId = row[idColumn]?.ToString()?.Trim() ?? "";
                        if (itemId.Length == 0) continue;
                        var text = row[textColumn]?.ToString()?.Trim();
                        items.Add(new AccountListItem { id = itemId, text = string.IsNullOrEmpty(text) ? itemId : text });
                    }
                }
            }
            catch
            {
                // A broken query leaves the list empty; the setup page shows the SQL error itself.
            }
            return items;
        }

        /// <summary>
        /// Asks the Dotnet Report portal to email a user a link to set their portal password.
        /// </summary>
        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> SendUserPasswordSetup([FromBody] SendPasswordSetupCall data)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode) return Unauthorized();
            if (string.IsNullOrEmpty(data?.email)) return BadRequest(new { Message = "Email is required" });

            var portalUrl = _configuration.GetValue<string>("dotNetReport:portalUrl")
                            ?? DotNetReportHelper.StaticConfig?.GetValue<string>("dotNetReport:portalUrl")
                            ?? "https://dotnetreport.com/portal";
            var forgotUrl = portalUrl.TrimEnd('/') + "/Account/ForgotPassword";

            using (var handler = new HttpClientHandler { CookieContainer = new CookieContainer(), AllowAutoRedirect = false })
            using (var client = new HttpClient(handler))
            {
                var page = await client.GetAsync(forgotUrl);
                if (!page.IsSuccessStatusCode)
                    return BadRequest(new { Message = "Could not reach the Dotnet Report portal" });

                var html = await page.Content.ReadAsStringAsync();
                var token = Regex.Match(html, @"name=""__RequestVerificationToken""[^>]*value=""([^""]+)""").Groups[1].Value;
                if (string.IsNullOrEmpty(token))
                    token = Regex.Match(html, @"value=""([^""]+)""[^>]*name=""__RequestVerificationToken""").Groups[1].Value;
                if (string.IsNullOrEmpty(token))
                    return BadRequest(new { Message = "Could not read the portal request token" });

                var form = new FormUrlEncodedContent(new[]
                {
                    new KeyValuePair<string, string>("__RequestVerificationToken", token),
                    new KeyValuePair<string, string>("Email", data.email)
                });

                var response = await client.PostAsync(forgotUrl, form);

                // Success redirects to ForgotPasswordConfirmation; a failure re-renders the form.
                var redirected = (int)response.StatusCode == 302
                                 && (response.Headers.Location?.ToString() ?? "").IndexOf("ForgotPasswordConfirmation", StringComparison.OrdinalIgnoreCase) >= 0;
                if (!redirected)
                    return BadRequest(new { Message = "Could not send the password setup email, check the user has a valid email on the portal" });

                return Ok(new { success = true });
            }
        }

        public class SendPasswordSetupCall
        {
            public string email { get; set; }
        }

        [HttpGet]
        public async Task<IActionResult> PreviewEmailList(int id)
        {
            var settings = GetSettings();
            try
            {
                using (var client = new HttpClient())
                {
                    client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                    var url = settings.ApiUrl + "/ReportApi/GetDataDrivenQuerySql"
                        + "?account=" + settings.AccountApiToken
                        + "&dataConnect=" + settings.DataConnectApiToken
                        + "&id=" + id
                        + "&clientId=" + settings.ClientId
                        + "&userId=" + settings.UserId
                        + "&dataFilters=" + WebUtility.UrlEncode(DotNetReportHelper.CurrentDataFilters);

                    var response = await client.GetAsync(new Uri(url));
                    var stringContent = await response.Content.ReadAsStringAsync();
                    if (!response.IsSuccessStatusCode)
                        return Ok(new { success = false, message = "Could not load the Email List." });

                    dynamic result = JsonConvert.DeserializeObject<dynamic>(stringContent);
                    string encryptedSql = result?.sql;
                    string connectKey = result?.connectKey;
                    if (string.IsNullOrEmpty(encryptedSql))
                        return Ok(new { success = false, message = "This Email List has no query." });

                    var rows = await DotNetReportHelper.GetDataDrivenQueryRows(encryptedSql, connectKey);
                    var emails = DotNetReportHelper.ExtractEmailRecipients(rows);
                    var columns = rows == null ? new List<string>() : rows.Columns.Cast<System.Data.DataColumn>().Select(c => c.ColumnName).ToList();

                    return Ok(new
                    {
                        success = true,
                        total = emails.Count,
                        rowCount = rows == null ? 0 : rows.Rows.Count,
                        columns = columns,
                        emails = emails.Take(200).ToList()
                    });
                }
            }
            catch (Exception ex)
            {
                return Ok(new { success = false, message = ex.Message });
            }
        }

        /// <summary>
        /// Email settings are kept in appsettings.dotnetreport.json on this server, so they are taken out of the
        /// Account Settings sent to Dotnet Report.
        /// </summary>
        private static string WithoutEmailSettings(string settingsJson)
        {
            try
            {
                var values = Newtonsoft.Json.Linq.JObject.Parse(settingsJson ?? "{}");
                foreach (var key in values.Properties().Select(p => p.Name).ToList())
                {
                    if (key.StartsWith("email", StringComparison.OrdinalIgnoreCase) || key.StartsWith("sendGrid", StringComparison.OrdinalIgnoreCase))
                        values.Remove(key);
                }
                return values.ToString(Newtonsoft.Json.Formatting.None);
            }
            catch
            {
                return settingsJson;
            }
        }

        /// <summary>The email settings for the Setup page, with the password and SendGrid key masked. Admin Mode only.</summary>
        [HttpGet]
        public IActionResult GetEmailSettings()
        {
            if (!GetSettings().CanUseAdminMode)
                return StatusCode(403, new { success = false, message = "You are not authorized to perform this action" });

            return new JsonResult(DotNetReportHelper.GetEmailSettings(maskSecrets: true), new JsonSerializerOptions { PropertyNamingPolicy = null });
        }

        /// <summary>Saves the email settings in appsettings.dotnetreport.json on this server. Admin Mode only.</summary>
        [ValidateAntiForgeryToken]
        [HttpPost]
        public IActionResult SaveEmailSettings([FromBody] DotNetReportEmailSettings model)
        {
            if (!GetSettings().CanUseAdminMode)
                return StatusCode(403, new { success = false, message = "You are not authorized to perform this action" });

            try
            {
                DotNetReportHelper.SaveEmailSettings(model ?? new DotNetReportEmailSettings());
                return Ok(new { success = true });
            }
            catch (Exception ex)
            {
                return Ok(new { success = false, message = ex.Message });
            }
        }

        public class SwitchWorkspaceCall
        {
            public string dataConnect { get; set; }
        }

        /// <summary>
        /// Switches the whole app to another Workspace of this account, saved in appsettings.dotnetreport.json.
        /// Admin Mode only.
        /// </summary>
        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> SwitchWorkspace([FromBody] SwitchWorkspaceCall data)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode)
                return StatusCode(403, new { success = false, message = "You are not authorized to perform this action" });

            var dataConnect = (data?.dataConnect ?? "").Trim();
            if (string.IsNullOrEmpty(dataConnect)) return Ok(new { success = false, message = "Please choose a Workspace" });

            try
            {
                // Only a Workspace of this account, so the app can't be pointed at something else
                using (var client = new HttpClient())
                {
                    client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                    var response = await client.GetAsync($"{settings.ApiUrl}/ReportApi/GetDataConnectKey?account={Uri.EscapeDataString(settings.AccountApiToken ?? "")}&dataConnect={Uri.EscapeDataString(dataConnect)}");
                    if (!response.IsSuccessStatusCode) return Ok(new { success = false, message = "That Workspace was not found in your account" });
                }

                DotNetReportHelper.SwitchWorkspace(dataConnect);
                ClearPermissionCache();
                return Ok(new { success = true, message = "The app now uses this Workspace" });
            }
            catch (Exception ex)
            {
                return Ok(new { success = false, message = ex.Message });
            }
        }

        public class SendTestEmailCall
        {
            public string email { get; set; }
        }

        /// <summary>
        /// Sends a test email with the saved email settings. Admin Mode only.
        /// </summary>
        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> SendTestEmail([FromBody] SendTestEmailCall data)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode)
                return StatusCode(403, new { success = false, message = "You are not authorized to perform this action" });

            var email = (data?.email ?? "").Trim();
            if (string.IsNullOrEmpty(email)) return Ok(new { success = false, message = "Email is required" });

            try
            {
                using (var mail = new System.Net.Mail.MailMessage
                {
                    Subject = "Dotnet Report test email",
                    IsBodyHtml = true,
                    Body = "<p>Your email settings are working.</p>"
                })
                {
                    mail.To.Add(email);
                    await DotNetReportEmail.SendAsync(_configuration, mail);
                }
                return Ok(new { success = true });
            }
            catch (Exception ex)
            {
                return Ok(new { success = false, message = ex.Message });
            }
        }

        public async Task<IActionResult> GetUsersAndRoles()
        {
            var settings = GetSettings();

            // These report permission settings will be applied by default to any new report user creates, leave black to allow access to all
            var newReportClientId = ""; // comma separated client ids to set report permission when new report is created
            var newReportEditUserId = ""; // comma separated user ids for report edit permission when new report is created
            var newReportViewUserId = ""; // comma separated user ids for report view permission when new report is created
            var newReportEditUserRoles = ""; // comma separated user roles for report edit permission when new report is created
            var newReportViewUserRoles = ""; // comma separated user roles for report view permission when new report is created

            var managed = GetManagedUsersAndRoles(settings);
            var userSource = managed?.userSource ?? "code";
            var codeClientIds = settings.ClientIds.Select(c => (object)new AccountListItem { id = c, text = c }).ToList();
            List<object> users, clientIds;
            List<string> userRoles;
            if (userSource == "portal" || userSource == "sso")
            {
                // Access is granted by email, so it matches the settings.UserId an application passes in.
                users = managed.users.Select(u => (object)new AccountListItem { id = u.email, text = u.email }).ToList();
                userRoles = managed.roles.Select(r => r.text).ToList();
                clientIds = managed.clientIds != null && managed.clientIds.Any()
                    ? managed.clientIds.Cast<object>().ToList()
                    : codeClientIds;
            }
            else if (userSource == "sql")
            {
                users = (await GetSqlSourceList(settings, "Users")).Cast<object>().ToList();
                userRoles = (await GetSqlSourceList(settings, "UserRoles")).Select(r => r.text).ToList();
                clientIds = (await GetSqlSourceList(settings, "Clients")).Cast<object>().ToList();
            }
            else
            {
                users = settings.Users.Cast<object>().ToList();
                userRoles = settings.UserRoles;
                clientIds = codeClientIds;
            }

            bool noDatabase = false;
            if (!(string.IsNullOrEmpty(settings.AccountApiToken) || settings.AccountApiToken == "Your Public Account Api Token"))
            {
                try
                {
                    var connect = DotNetReportHelper.GetConnection();
                    var dbConfig = DotNetReportHelper.GetDbConnectionSettings(connect.AccountApiKey, connect.DatabaseApiKey);
                    noDatabase = dbConfig == null
                        || string.IsNullOrEmpty(dbConfig["DatabaseType"]?.ToString())
                        || string.IsNullOrEmpty(dbConfig["ConnectionString"]?.ToString());
                }
                catch { noDatabase = true; }
            }

            return Ok(new
            {
                noAccount = string.IsNullOrEmpty(settings.AccountApiToken) || settings.AccountApiToken == "Your Public Account Api Token",
                noDatabase,
                users,
                userRoles,
                clientIds,
                clientIdLabel = managed?.clientIdLabel,
                userSource,
                codeUsers = settings.Users,
                codeUserRoles = settings.UserRoles,
                codeClientIds = settings.ClientIds,
                currentUserId = settings.UserId,
                currentUserRoles = settings.CurrentUserRole,
                currentUserName = settings.UserName,
                allowAdminMode = settings.CanUseAdminMode,
                permissions = GetUserPermissions(settings),
                userIdForSchedule = settings.UserIdForSchedule,
                userIdForFilter = settings.UserIdForFilter,
                dataFilters = new { }, // don't expose to front end
                clientId = settings.ClientId,

                newReportClientId,
                newReportEditUserId,
                newReportViewUserId,
                newReportEditUserRoles,
                newReportViewUserRoles
            });
        }        

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> GetSchemaFromSql([FromBody] SchemaFromSqlCall data)
        {
            try
            {
                var table = new TableViewModel
                {
                    AllowedRoles = new List<string>(),
                    Columns = new List<ColumnViewModel>(),
                    CustomTable = true,
                    Selected = true
                };

                var decrypted = DotNetReportHelper.TryDecrypt(data.value);
                // Outside Admin Mode only server-encrypted SQL
                if (!GetSettings().CanUseAdminMode && decrypted == data.value)
                {
                    return StatusCode(403, new { Message = "You are not authorized to perform this action" });
                }
                data.value = decrypted;

                if (!DotNetReportHelper.IsReadOnlySelectSql(data.value, out var sqlReason))
                {
                    throw new Exception("Invalid SQL: " + sqlReason);
                }
                table.CustomTableSql = data.value;

                var connect = DotNetReportHelper.GetConnection();
                var dbConfig = DotNetReportHelper.GetDbConnectionSettings(connect.AccountApiKey, connect.DatabaseApiKey);
                if (dbConfig == null)
                {
                    throw new Exception("Data Connection settings not found");
                }

                var dbtype = dbConfig["DatabaseType"].ToString();
                string connectionString = dbConfig["ConnectionString"].ToString();
                IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(dbtype);
                table = await databaseConnection.GetSchemaFromSql(connectionString, table, data.value, data.dynamicColumns);

                return new JsonResult(table, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
            catch (Exception ex)
            {
                Response.StatusCode = 500;
                return new JsonResult(new { ex.Message }, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
        }


        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> GetPreviewFromSql(SchemaFromSqlCall data)
        {
            // Admin Mode only
            if (!GetSettings().CanUseAdminMode)
            {
                return StatusCode(403, new { Message = "You are not authorized to perform this action" });
            }
            string reportSql = data.value;
            int pageNumber = 1;
            int pageSize = 100;
            var sql = "";

            try
            {
                if (string.IsNullOrEmpty(reportSql))
                {
                    throw new Exception("Query not found");
                }
                sql = DotNetReportHelper.TryDecrypt(HttpUtility.HtmlDecode(reportSql));
                sql = ConvertTopQuery(sql, DotNetReportHelper.dbtype);
                if (!DotNetReportHelper.IsReadOnlySelectSql(sql, out var sqlReason))
                {
                    throw new Exception("Invalid SQL: " + sqlReason);
                }
                List<string> fields = new List<string>();
                List<string> sqlFields = new List<string>();
                // Execute sql
                var connect = DotNetReportHelper.GetConnection();
                var dbConfig = DotNetReportHelper.GetDbConnectionSettings(connect.AccountApiKey, connect.DatabaseApiKey);
                if (dbConfig == null)
                {
                    throw new Exception("Data Connection settings not found");
                }

                var dbtype = dbConfig["DatabaseType"].ToString();
                string connectionString = dbConfig["ConnectionString"].ToString();
                IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(dbtype);
                var dtPaged = databaseConnection.ExecuteQuery(connectionString, sql);

                var model = new DotNetReportResultModel
                {
                    ReportData = DotNetReportHelper.DataTableToDotNetReportDataModel(dtPaged, fields),
                    ReportSql = sql,
                    ReportDebug = Request.Host.Host.Contains("localhost"),
                    Pager = new DotNetReportPagerModel
                    {
                        CurrentPage = pageNumber,
                        PageSize = pageSize,
                        TotalRecords = 100,
                        TotalPages = 1
                    }
                };

                return new JsonResult(model, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }

            catch (Exception ex)
            {
                var model = new DotNetReportResultModel
                {
                    ReportData = new DotNetReportDataModel(),
                    ReportSql = sql,
                    HasError = true,
                    Exception = ex.Message,
                    ReportDebug = Request.Host.Host.Contains("localhost"),
                };

                return new JsonResult(model, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
        }
        public static string ConvertTopQuery(string sql, string dbtype)
        {
            if (string.IsNullOrWhiteSpace(sql) || string.IsNullOrWhiteSpace(dbtype))
                return sql;
            if (dbtype.Equals("MS SQL", StringComparison.OrdinalIgnoreCase))
                return sql;
            switch (dbtype)
            {
                case "MySql":
                    sql = sql.Replace("[", "`").Replace("]", "`");
                    break;

                case "PostgreSQL":
                    sql = sql.Replace("[", "\"").Replace("]", "\"");
                    break;

                case "Oracle":
                    sql = sql.Replace("[", "").Replace("]", "");
                    break;
            }

            if (sql.Contains("TOP", StringComparison.OrdinalIgnoreCase))
            {
                var m = System.Text.RegularExpressions.Regex.Match(sql, @"TOP\s+(\d+)", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                if (m.Success)
                {
                    var top = m.Groups[1].Value;
                    sql = System.Text.RegularExpressions.Regex.Replace(sql, @"TOP\s+\d+", "", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                    sql = System.Text.RegularExpressions.Regex.Replace(sql, @"\[(.*?)\]", "`$1`").Trim();
                    if (dbtype.Equals("MySql", StringComparison.OrdinalIgnoreCase) ||
                        dbtype.Equals("PostgreSQL", StringComparison.OrdinalIgnoreCase))
                    {
                        sql = sql.TrimEnd(';') + $" LIMIT {top};";
                    }
                    else if (dbtype.Equals("Oracle", StringComparison.OrdinalIgnoreCase))
                    {
                        sql = $"SELECT * FROM ({sql}) WHERE ROWNUM <= {top}";
                    }
                }
            }
            return sql;
        }
        private SortedList<string, string> GetTimezones()
        {
            var timeZones = TimeZoneInfo.GetSystemTimeZones();
            SortedList<string, string> timeZoneList = new SortedList<string, string>();
            timeZoneList[""] = "";

            foreach (TimeZoneInfo timezone in timeZones)
            {
                DateTime localTime = TimeZoneInfo.ConvertTimeFromUtc(DateTime.Now.ToUniversalTime(), timezone);
                TimeSpan localOffset = timezone.GetUtcOffset(localTime);

                string offset = localOffset.ToString();
                if (!offset.Contains("-"))
                {
                    offset = $"+{offset}";
                }

                string display = $"(GMT {offset}) {timezone.StandardName}";
                if (timezone.IsDaylightSavingTime(localTime))
                {
                    display = $"{display} (active daylight savings)";
                }

                timeZoneList[display] = timezone.Id;
            }

            return timeZoneList;
        }

        [AllowAnonymous]
        [HttpGet]
        public async Task<IActionResult> GetAllTimezones()
        {
            try
            {
                var timeZones = GetTimezones(); // Call your existing GetTimezones method
                return new JsonResult(timeZones, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
            catch (Exception ex)
            {
                Response.StatusCode = 500;
                return new JsonResult(new { ex.Message }, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
        }

        private string GetWarnings(string sql)
        {
            var warning = "";
            if (sql.ToLower().Contains("cross join"))
            {
                warning += "Some data used in this report have relations that are not setup properly, so data might duplicate incorrectly.<br/>";
            }

            return warning;
        }

        [HttpPost]
        public async Task<IActionResult> BuildDynamicFunctions()
        {
            try
            {
                var settings = GetSettings();
                var functions = await DotNetReportHelper.GetApiFunctions();
                DynamicCodeRunner.BuildAssembly(functions);

                return Ok(new { success = true });
            }
            catch (Exception ex)
            {               
                return BadRequest(new
                {
                    success = false,
                    errorMessage = ex.Message
                });
            }
        }

        [CustomAuthorize(ClaimsStore.AllowSetupPageAccess)]
        [HttpGet]
        public async Task<IActionResult> LoadSetupSchema(string? databaseApiKey = "", bool? onlyApi = null)
        {
            try
            {
                var settings = GetSettings();

                if (string.IsNullOrEmpty(settings.AccountApiToken))
                {
                    return new JsonResult(new { noAccount = true }, new JsonSerializerOptions() { PropertyNamingPolicy = null });
                }

                if (!settings.CanUseAdminMode)
                {
                    throw new Exception("Not Authorized to access this Resource");
                }

                var connect = DotNetReportHelper.GetConnection(databaseApiKey);
                var dbConfig = DotNetReportHelper.GetDbConnectionSettings(connect.AccountApiKey, connect.DatabaseApiKey) ?? new JObject();
                if (dbConfig == null)
                {
                    throw new Exception("Data Connection settings not found");
                }

                var _dbtype = dbConfig["DatabaseType"]?.ToString() ?? DotNetReportHelper.dbtype;
                string connectionString = dbConfig["ConnectionString"]?.ToString();
                IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(_dbtype);

                var tables = new List<TableViewModel>();
                var procedures = new List<TableViewModel>();
                var functions = new List<CustomFunctionModel>();
                if (onlyApi.GetValueOrDefault())
                {
                    tables.AddRange(await DotNetReportHelper.GetApiTables(connect.AccountApiKey, connect.DatabaseApiKey, true));
                }
                else
                {
                    tables.AddRange(await databaseConnection.GetTables(connectionString, "TABLE", connect.AccountApiKey, connect.DatabaseApiKey));
                    tables.AddRange(await databaseConnection.GetTables(connectionString, "VIEW", connect.AccountApiKey, connect.DatabaseApiKey));
                }
                procedures.AddRange(await DotNetReportHelper.GetApiProcs(connect.AccountApiKey, connect.DatabaseApiKey));
                functions.AddRange(await DotNetReportHelper.GetApiFunctions(connect.AccountApiKey, connect.DatabaseApiKey));

                var model = new ManageViewModel
                {
                    ApiUrl = connect.ApiUrl,
                    AccountApiKey = connect.AccountApiKey,
                    DatabaseApiKey = connect.DatabaseApiKey,
                    Tables = tables,
                    Procedures = procedures,
                    Functions = functions,
                    DbConfig = PageDbConfig(dbConfig),
                    UserAndRolesConfig = new UserRolesConfig { RequireLogin = true, UserRolesSource = true, UsersSource = true },
                    CurrentUserId = settings.UserId
                };

                return new JsonResult(model, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
            catch (HttpRequestException ex) when (ex.StatusCode == null)
            {
                return ApiUnavailable();
            }
            catch (Exception ex)
            {
                return new JsonResult(new { Message = ex.Message }, new JsonSerializerOptions() { PropertyNamingPolicy = null }) { StatusCode = (int)HttpStatusCode.InternalServerError };
            }
        }

        [CustomAuthorize(ClaimsStore.AllowSetupPageAccess)]
        [HttpPost]
        public async Task<IActionResult> UpdateUserConfigSetting(UpdateUserConfigModel model)
        {
            try
            {
                var settings = GetSettings();
                if (!settings.CanUseAdminMode)
                {
                    throw new Exception("Not Authorized to access this Resource");
                }

                DotNetReportHelper.UpdateUserConfigSetting(model);


                return new JsonResult(new
                {
                    success = true,
                    message = $"User Setting updated successfully"
                }, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
            catch (Exception ex)
            {

                return new JsonResult(new
                {
                    success = false,
                    message = ex.Message
                }, new JsonSerializerOptions() { PropertyNamingPolicy = null });

            }
        }
        

        [CustomAuthorize(ClaimsStore.AllowSetupPageAccess)]
        [HttpPost]
        public async Task<IActionResult> SaveAppSettings(AppSettingModel model)
        {
            try
            {
                var settings = GetSettings();
                if (!settings.CanUseAdminMode)
                {
                    throw new Exception("Not Authorized to access this Resource");
                }

                DotNetReportHelper.SaveAppSettings(model);

                return new JsonResult(new
                {
                    success = true,
                    message = $"Settings Saved Successfully"
                }, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
            catch (Exception ex)
            {

                return new JsonResult(new
                {
                    success = false,
                    message = ex.Message
                }, new JsonSerializerOptions() { PropertyNamingPolicy = null });

            }
        }

        [CustomAuthorize(ClaimsStore.AllowSetupPageAccess)]
        [HttpPost]
        public async Task<IActionResult> SwitchDbConnection([FromBody] string dataConnection)
        {
            try
            {
                var settings = GetSettings();
                if (!settings.CanUseAdminMode)
                {
                    throw new Exception("Not Authorized to access this Resource");
                }
               
                if (!string.IsNullOrEmpty(dataConnection))
                {
                    DotNetReportHelper.UpdateConfigurationFile(settings.AccountApiToken, "", dataConnection);
                }
                return new JsonResult(new
                {
                    success = true,
                    message = $"Connection Switched Successfully"
                }, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
            catch (Exception ex)
            {

                return new JsonResult(new
                {
                    success = false,
                    message = ex.Message
                }, new JsonSerializerOptions() { PropertyNamingPolicy = null });

            }
        }

        public async Task<IActionResult> AppSettings()
        {
            try
            {
                var settings = DotNetReportHelper.GetAppSettings();
                return new JsonResult(settings, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
            catch (Exception ex)
            {
                return new JsonResult(new
                {
                    success = false,
                    message = ex.Message
                }, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
        }

        /// <summary>
        /// The server and database a connection string points to, to show on the setup page. The rest of the
        /// connection string, with any password, stays on the server.
        /// </summary>
        private static (string server, string database) DescribeConnectionString(string connectionString)
        {
            try
            {
                var builder = new System.Data.Common.DbConnectionStringBuilder { ConnectionString = connectionString ?? "" };
                string pick(params string[] keys) => keys.Select(k => builder.TryGetValue(k, out var v) ? v?.ToString() : null).FirstOrDefault(v => !string.IsNullOrWhiteSpace(v)) ?? "";
                return (pick("Server", "Data Source", "Host", "Address", "Addr", "Network Address"), pick("Database", "Initial Catalog"));
            }
            catch
            {
                return ("", "");
            }
        }

        private static (string server, string database) DescribeDbConnection(Newtonsoft.Json.Linq.JObject saved)
        {
            if (saved["ConnectionType"]?.ToString() == "Build")
                return (saved["DatabaseHost"]?.ToString() ?? "", saved["DatabaseName"]?.ToString() ?? "");

            // A key in appsettings.json is read now, so a changed connection string shows straight away
            var key = saved["ConnectionKey"]?.ToString();
            var connectionString = string.IsNullOrEmpty(key) ? null : DotNetReportHelper.GetAppConnectionString(key, false);
            return DescribeConnectionString(string.IsNullOrEmpty(connectionString) ? saved["ConnectionString"]?.ToString() : connectionString);
        }

        // The saved connection for the setup page, without the connection string or password
        private static Dictionary<string, string> PageDbConfig(dynamic dbConfig)
        {
            var page = ((Newtonsoft.Json.Linq.JObject)dbConfig).DeepClone() as Newtonsoft.Json.Linq.JObject;
            page.Remove("ConnectionString");
            page.Remove("Password");
            return page.ToObject<Dictionary<string, string>>();
        }

        /// <summary>
        /// The workspace's saved database connection for the setup page, without the connection string or password.
        /// </summary>
        private static Dictionary<string, string> GetDbConfigForPage(string accountApiKey, string databaseApiKey)
        {
            var result = new Dictionary<string, string>();
            try
            {
                if (DotNetReportHelper.GetDbConnectionSettings(accountApiKey, databaseApiKey) is Newtonsoft.Json.Linq.JObject saved)
                {
                    foreach (var key in new[] { "DatabaseType", "ConnectionType", "ConnectionKey", "DatabaseHost", "DatabasePort", "DatabaseName", "Username", "AuthenticationType", "ProviderName" })
                        result[key] = saved[key]?.ToString() ?? "";
                    result["HasPassword"] = string.IsNullOrEmpty(saved["Password"]?.ToString()) ? "false" : "true";
                    var (server, database) = DescribeDbConnection(saved);
                    result["ConnectedServer"] = server;
                    result["ConnectedDatabase"] = database;
                }
            }
            catch
            {
                // No saved connection: the app's own connection string is used
            }
            return result;
        }

        /// <summary>
        /// Tests or saves the workspace's database connection, stored in appsettings.dotnetreport.json on this server.
        /// Admin Mode only.
        /// </summary>
        [CustomAuthorize(ClaimsStore.AllowSetupPageAccess)]
        [ValidateAntiForgeryToken]
        [HttpPost]
        public IActionResult UpdateDbConnection([FromBody] UpdateDbConnectionModel model)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode)
                return StatusCode(403, new { success = false, message = "You are not authorized to perform this action" });

            try
            {
                // The saved password is never sent to the page, so a blank one means keep it
                if (model.connectionType == "Build" && string.Equals(model.dbAuthType, "Username", StringComparison.OrdinalIgnoreCase) && string.IsNullOrEmpty(model.dbPassword)
                    && DotNetReportHelper.GetDbConnectionSettings(model.account, model.dataConnect) is Newtonsoft.Json.Linq.JObject saved)
                {
                    model.dbPassword = saved["Password"]?.ToString() ?? "";
                }

                DotNetReportHelper.UpdateDbConnection(model);

                var (server, database) = model.connectionType == "Build"
                    ? (model.dbServer, model.dbName)
                    : DescribeConnectionString(DotNetReportHelper.GetAppConnectionString(model.connectionKey, false));
                var where = string.Join(", ", new[] { server, database }.Where(x => !string.IsNullOrWhiteSpace(x)));
                return Ok(new
                {
                    success = true,
                    message = (model.testOnly ? "Connected to the database" : "Database connection saved") + (where == "" ? "" : " (" + where + ")"),
                    connectedServer = server,
                    connectedDatabase = database
                });
            }
            catch (Exception ex)
            {
                return Ok(new { success = false, message = ex.Message });
            }
        }

        public class SearchProcCall {
            public string value { get; set; }
            public string accountKey { get; set; }
            public string dataConnectKey { get; set; }
            public bool dynamicColumns { get; set; } = false;
        }

        public class SchemaFromSqlCall : SearchProcCall
        {
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> SearchProcedure([FromBody] SearchProcCall data)
        {
            try
            {
                string value = data.value; string accountKey = data.accountKey; string dataConnectKey = data.dataConnectKey;
                var dbConfig = DotNetReportHelper.GetDbConnectionSettings(accountKey, dataConnectKey) ?? new JObject();
                if (dbConfig == null)
                {
                    throw new Exception("Data Connection settings not found");
                }

                var dbtype = dbConfig["DatabaseType"].ToString();
                string connectionString = dbConfig["ConnectionString"].ToString();
                IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(dbtype);


                return new JsonResult(await databaseConnection.GetSearchProcedure(connectionString, value, accountKey, dataConnectKey), new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
            catch (Exception ex)

            {
                Response.StatusCode = 500;
                return new JsonResult(new { ex.Message }, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
        }

        public class DatabaseRelationsCall
        {
            public string? accountKey { get; set; }
            public string? dataConnectKey { get; set; }
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<IActionResult> GetDatabaseRelations([FromBody] DatabaseRelationsCall data)
        {
            try
            {
                var settings = GetSettings();
                if (!settings.CanUseAdminMode) throw new Exception("Not Authorized to access this Resource");

                var dbConfig = DotNetReportHelper.GetDbConnectionSettings(data.accountKey, data.dataConnectKey);
                if (dbConfig == null) throw new Exception("Data Connection settings not found");
                IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(dbConfig["DatabaseType"].ToString());
                return new JsonResult(await databaseConnection.GetForeignKeys(dbConfig["ConnectionString"].ToString(), data.dataConnectKey), new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
            catch (Exception ex)
            {
                Response.StatusCode = 500;
                return new JsonResult(new { ex.Message }, new JsonSerializerOptions() { PropertyNamingPolicy = null });
            }
        }

        private class checkAccessModel {
            public bool hasAccess { get; set; }
            public string access { get; set; }
        }
        private async Task ValidateAccess(string userId, string reportSql = "", int reportId = 0, int dashboardId = 0, int folderId = 0, bool adminMode = false)
        {
            var isValid = true;
            var settings = GetSettings();
            if ((adminMode && settings.CanUseAdminMode) || (string.IsNullOrEmpty(settings.UserId) && !settings.CurrentUserRole.Any())) return;
            if (!string.IsNullOrEmpty(settings.UserId) && settings.UserId != userId)
            {
                isValid = false;
            }

            if (!string.IsNullOrEmpty(reportSql) && reportId <= 0)
            {

                var sql = DotNetReportHelper.Decrypt(reportSql);
                if (sql.StartsWith("{\"sql\""))
                {
                    var qry = JsonConvert.DeserializeObject<SqlQuery>(sql);
                    if (qry.reportId > 0)
                    {
                        reportId = qry.reportId;
                    }
                }
            }
            if (reportId > 0 || dashboardId > 0 || folderId > 0)
            {
                using (var client = new HttpClient())
                {
                    client.DefaultRequestHeaders.TryAddWithoutValidation(DotNetReportAppMode.VersionHeader, DotNetReportAppMode.VersionHeaderValue);
                    var content = new FormUrlEncodedContent(new[]
                    {
                        new KeyValuePair<string, string>("account", settings.AccountApiToken),
                        new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken),
                        new KeyValuePair<string, string>("clientId", settings.ClientId),
                        new KeyValuePair<string, string>("userId", settings.UserId),
                        new KeyValuePair<string, string>("userRole", String.Join(",", settings.CurrentUserRole)),
                        new KeyValuePair<string, string>("reportId", reportId.ToString()),
                        new KeyValuePair<string, string>("dashboardId", dashboardId.ToString()),
                        new KeyValuePair<string, string>("folderId", folderId.ToString()),
                    });

                    var response = await client.PostAsync(new Uri(settings.ApiUrl + $"/ReportApi/CheckReportAccess"), content);
                    var stringContent = await response.Content.ReadAsStringAsync();

                    var model = JsonConvert.DeserializeObject<checkAccessModel>(stringContent);
                    isValid = model.hasAccess;
                }
            }

            if (!isValid)
            {
                throw new Exception("Could not validate access");
            }
        }

        [HttpPost]
        public async Task<IActionResult> DownloadExcel(
            [FromForm] string reportSql,
            [FromForm] string connectKey,
            [FromForm] string reportName,
            [FromForm] bool allExpanded,
            [FromForm] bool hasSubreports,
            [FromForm] string expandSqls,
            [FromForm] string chartData = null,
            [FromForm] string columnDetails = null,
            [FromForm] bool includeSubtotal = false,
            [FromForm] bool pivot = false,
            [FromForm] string pivotColumn = null,
            [FromForm] string pivotFunction = null,
            [FromForm] string onlyAndGroupInColumnDetail = null,
            [FromForm] bool isSubReport = false,
            [FromForm] string userId = "",
            [FromForm] bool adminMode = false,
            [FromForm] bool subTotalPerGroup = false,
            [FromForm] string totalRowFormat = "row",
            [FromForm] string filterDetailsText = null,
            [FromForm] string defaultDateFormat = null,
            [FromForm] string outerGroupLayout = null,
            [FromForm] bool outerGroupPageBreak = false,
            [FromForm] string outerGroupBandStyles = null,
            [FromForm] string headerStyle = null,
            [FromForm] bool hideReportName = false)
        {
            GetSettings(); // must be called directly here so CurrentDataFilters flows to RunReportApiCall
            reportSql = HttpUtility.HtmlDecode(reportSql);
            await ValidateAccess(userId, reportSql, adminMode: adminMode);
            chartData = HttpUtility.UrlDecode(chartData);
            chartData = chartData?.Replace(" ", " +");
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var columns = string.IsNullOrEmpty(columnDetails) ? new List<ReportHeaderColumn>() : Newtonsoft.Json.JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(columnDetails));
            var onlyAndGroupInDetailColumns = string.IsNullOrEmpty(onlyAndGroupInColumnDetail) ? new List<ReportHeaderColumn>() : Newtonsoft.Json.JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(onlyAndGroupInColumnDetail));
            Func<int, int, bool, Task<string>> linkedReportResolver = hasSubreports ? (reportId, filterId, filterValue) => ResolveLinkedReportTemplate(reportId, filterId, adminMode) : null;
            var excel = await DotNetReportHelper.GetExcelFile(reportSql, connectKey, HttpUtility.UrlDecode(reportName), chartData, allExpanded, hasSubreports, HttpUtility.UrlDecode(expandSqls), columns, includeSubtotal, pivot, pivotColumn, pivotFunction, onlyAndGroupInDetailColumns, isSubReport, subTotalPerGroup, totalRowFormat, HttpUtility.UrlDecode(filterDetailsText), linkedReportResolver, outerGroupLayout: outerGroupLayout, outerGroupPageBreak: outerGroupPageBreak,
                bandStyles: string.IsNullOrEmpty(outerGroupBandStyles) ? null : Newtonsoft.Json.JsonConvert.DeserializeObject<List<NestedBandStyle>>(outerGroupBandStyles),
                headerStyle: string.IsNullOrEmpty(headerStyle) ? null : Newtonsoft.Json.JsonConvert.DeserializeObject<NestedBandStyle>(headerStyle),
                hideReportName: hideReportName);
            Response.Headers.Add("content-disposition", "attachment; filename=" + reportName + ".xlsx");
            Response.ContentType = "application/vnd.ms-excel";

            return File(excel, "application/vnd.ms-excel", reportName + ".xlsx");
        }

        [HttpPost]
        public async Task<IActionResult> DownloadPdf(
            [FromForm] bool adminMode,
            [FromForm] string printUrl,
            [FromForm] int reportId,
            [FromForm] string reportSql,
            [FromForm] string connectKey,
            [FromForm] string reportName,
            [FromForm] bool expandAll,
            [FromForm] string expandSqls = null,
            [FromForm] string pivotColumn = null,
            [FromForm] string pivotFunction = null,
            [FromForm] bool debug = false,
            [FromForm] string pageSize = "",
            [FromForm] string pageOrientation = "",
            [FromForm] bool includeSubTotal = false,
            [FromForm] bool includeColumnTotal = false,
            [FromForm] string userId = "",
            [FromForm] bool isSubreport = false,
            [FromForm] int pageNumber=1,
            [FromForm] int currentPageSize = 1,
            [FromForm] string defaultDateFormat = null)
        {

            var settings = GetSettings();

            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            reportSql = HttpUtility.HtmlDecode(reportSql);
            if (!adminMode)
            {
                await ValidateAccess(userId, reportSql, adminMode: adminMode);
            }
            var pdf = await DotNetReportHelper.GetPdfFile(HttpUtility.UrlDecode(printUrl), reportId, reportSql, HttpUtility.UrlDecode(connectKey), HttpUtility.UrlDecode(reportName),
                                settings.UserId, settings.ClientId, string.Join(",", settings.CurrentUserRole), JsonConvert.SerializeObject(settings.DataFilters), expandAll, expandSqls, pivotColumn, pivotFunction, false, debug, pageSize, pageOrientation,includeSubTotal,includeColumnTotal,isSubreport,pageNumber,currentPageSize, canUseAdminMode: settings.CanUseAdminMode);

            return File(pdf, "application/pdf", reportName + ".pdf");
        }

        [HttpPost]
        public async Task<IActionResult> DownloadPdfAlt(
           [FromForm] string reportSql,
           [FromForm] string connectKey,
           [FromForm] string reportName,
           [FromForm] bool allExpanded,
           [FromForm] string expandSqls,
           [FromForm] string onlyAndGroupInColumnDetail = null,
           [FromForm] string chartData = null,
           [FromForm] string columnDetails = null,
           [FromForm] bool includeSubtotal = false,
           [FromForm] bool pivot = false,
           [FromForm] string pivotColumn = null,
           [FromForm] string pivotFunction = null,
           [FromForm] string pageSize = "",
           [FromForm] string pageOrientation = "",
           [FromForm] string userId = "",
           [FromForm] bool adminMode = false,
           [FromForm] bool subTotalPerGroup = false,
           [FromForm] string filterDetailsText = null,
           [FromForm] string reportDescription = null,
           [FromForm] string defaultDateFormat = null,
           [FromForm] string reportType = null,
           [FromForm] string outerGroupLayout = null,
           [FromForm] bool outerGroupPageBreak = false,
           [FromForm] string outerGroupBandStyles = null,
           [FromForm] string headerStyle = null,
           [FromForm] string groupHeadingStyle = null)
        {
            GetSettings(); // must be called directly here so CurrentDataFilters flows to RunReportApiCall
            reportSql = HttpUtility.HtmlDecode(reportSql);
            await ValidateAccess(userId, reportSql, adminMode: adminMode);
            chartData = HttpUtility.UrlDecode(chartData);
            chartData = chartData?.Replace(" ", " +");
            reportName = HttpUtility.UrlDecode(reportName);
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var columns = columnDetails == null ? new List<ReportHeaderColumn>() : JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(columnDetails));
            var onlyAndGroupInDetailColumns = string.IsNullOrEmpty(onlyAndGroupInColumnDetail) ? new List<ReportHeaderColumn>() : Newtonsoft.Json.JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(onlyAndGroupInColumnDetail));

            var pdf = await DotNetReportHelper.GetPdfFileAlt(reportSql, connectKey, reportName, chartData, allExpanded, expandSqls, columns, includeSubtotal, pivot, pivotColumn, pivotFunction, pageSize, pageOrientation, subTotalPerGroup, HttpUtility.UrlDecode(filterDetailsText), HttpUtility.UrlDecode(reportDescription), onlyAndGroupInDetailColumns, reportType,
                outerGroupLayout: outerGroupLayout, outerGroupPageBreak: outerGroupPageBreak,
                bandStyles: string.IsNullOrEmpty(outerGroupBandStyles) ? null : JsonConvert.DeserializeObject<List<NestedBandStyle>>(outerGroupBandStyles),
                headerStyle: string.IsNullOrEmpty(headerStyle) ? null : JsonConvert.DeserializeObject<NestedBandStyle>(headerStyle),
                groupHeadingStyle: string.IsNullOrEmpty(groupHeadingStyle) ? null : JsonConvert.DeserializeObject<NestedBandStyle>(groupHeadingStyle));

            return File(pdf, "application/pdf", reportName + ".pdf");
        }

        [HttpPost]
        public async Task<IActionResult> DownloadWord(
            [FromForm] string reportSql,
            [FromForm] string connectKey,
            [FromForm] string reportName,
            [FromForm] bool allExpanded,
            [FromForm] string expandSqls,
            [FromForm] string chartData = null,
            [FromForm] string columnDetails = null,
            [FromForm] bool includeSubtotal = false,
            [FromForm] bool pivot = false,
            [FromForm] string pivotColumn = null,
            [FromForm] string pivotFunction = null,
            [FromForm] string pageSize = "",
            [FromForm] string pageOrientation = "",
            [FromForm] string userId = "",
            [FromForm] bool adminMode = false,
            [FromForm] string filterDetailsText = null,
            [FromForm] string headerHtml = null,
            [FromForm] string footerHtml = null,
            [FromForm] bool headerEveryPage = false,
            [FromForm] bool footerEveryPage = false,
            [FromForm] string currentUserName = null,
            [FromForm] string currentUserRoles = null,
            [FromForm] string customHtml = null,
            [FromForm] string defaultDateFormat = null,
            [FromForm] string headerStyle = null,
            [FromForm] bool hideReportName = false,
            [FromForm] string outerGroupLayout = null,
            [FromForm] bool outerGroupPageBreak = false,
            [FromForm] string outerGroupBandStyles = null,
            [FromForm] bool subTotalPerGroup = false,
            [FromForm] string printUrl = null,
            [FromForm] int reportId = 0,
            [FromForm] string reportType = null)
        {
            var settings = GetSettings(); // must be called directly here so CurrentDataFilters flows to RunReportApiCall
            reportSql = HttpUtility.HtmlDecode(reportSql);
            await ValidateAccess(userId, reportSql, adminMode: adminMode);
            customHtml = !string.IsNullOrEmpty(customHtml) ? HttpUtility.UrlDecode(customHtml) : null;
            // custom html with more rows than the screen shows: render every row on the print page, like the scheduled Word export
            if (reportType == "Html" && !string.IsNullOrEmpty(printUrl))
            {
                try
                {
                    var allRowsHtml = await DotNetReportHelper.GetReportRenderedHtml(HttpUtility.UrlDecode(printUrl), reportId, reportSql, connectKey, HttpUtility.UrlDecode(reportName),
                        settings.UserId, settings.ClientId, string.Join(",", settings.CurrentUserRole), JsonConvert.SerializeObject(settings.DataFilters), allExpanded, expandSqls,
                        pivotColumn, pivotFunction, canUseAdminMode: settings.CanUseAdminMode);
                    if (!string.IsNullOrWhiteSpace(allRowsHtml)) customHtml = allRowsHtml;
                }
                catch { /* keep the html from the screen */ }
            }
            chartData = HttpUtility.UrlDecode(chartData);
            chartData = chartData?.Replace(" ", " +");
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var columns = columnDetails == null ? new List<ReportHeaderColumn>() : JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(columnDetails));
            var word = await DotNetReportHelper.GetWordFile(reportSql, connectKey, HttpUtility.UrlDecode(reportName), chartData, allExpanded, HttpUtility.UrlDecode(expandSqls), columns, includeSubtotal, pivot, pivotColumn, pivotFunction, pageSize, pageOrientation, HttpUtility.UrlDecode(filterDetailsText),
                headerHtml: headerHtml != null ? HttpUtility.UrlDecode(headerHtml) : null,
                footerHtml: footerHtml != null ? HttpUtility.UrlDecode(footerHtml) : null,
                headerEveryPage: headerEveryPage,
                footerEveryPage: footerEveryPage,
                currentUserName: currentUserName,
                currentUserRoles: currentUserRoles,
                customHtml: customHtml,
                headerStyle: string.IsNullOrEmpty(headerStyle) ? null : Newtonsoft.Json.JsonConvert.DeserializeObject<NestedBandStyle>(headerStyle),
                hideReportName: hideReportName,
                outerGroupLayout: outerGroupLayout, outerGroupPageBreak: outerGroupPageBreak,
                bandStyles: string.IsNullOrEmpty(outerGroupBandStyles) ? null : Newtonsoft.Json.JsonConvert.DeserializeObject<List<NestedBandStyle>>(outerGroupBandStyles),
                subTotalPerGroup: subTotalPerGroup);
            Response.Headers.Add("content-disposition", "attachment; filename=" + reportName + ".docx");
            Response.ContentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            return File(word, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", reportName + ".docx");
        }

        // Matrix exports: the browser sends the table as shown (or fully expanded); no query runs here
        [HttpPost]
        public async Task<IActionResult> DownloadMatrix(
            [FromForm] string format,
            [FromForm] string matrixModel,
            [FromForm] string reportName,
            [FromForm] string reportDescription = null,
            [FromForm] bool hideReportName = false,
            [FromForm] string filterDetailsText = null,
            [FromForm] string pageSize = "",
            [FromForm] string pageOrientation = "",
            [FromForm] string headerHtml = null,
            [FromForm] string footerHtml = null,
            [FromForm] bool headerEveryPage = false,
            [FromForm] bool footerEveryPage = false,
            [FromForm] string currentUserName = null,
            [FromForm] string currentUserRoles = null)
        {
            GetSettings();
            var model = JsonConvert.DeserializeObject<MatrixExportModel>(matrixModel ?? "") ?? new MatrixExportModel();
            reportName = string.IsNullOrWhiteSpace(reportName) ? "Matrix" : reportName;
            headerHtml = DotNetReportHelper.SanitizeReportHtml(string.IsNullOrEmpty(headerHtml) ? null : HttpUtility.UrlDecode(headerHtml));
            footerHtml = DotNetReportHelper.SanitizeReportHtml(string.IsNullOrEmpty(footerHtml) ? null : HttpUtility.UrlDecode(footerHtml));

            switch ((format ?? "").ToLowerInvariant())
            {
                case "xlsx":
                    return File(MatrixExporter.ToExcel(model, reportName, reportDescription, filterDetailsText, hideReportName), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", reportName + ".xlsx");
                case "csv":
                    return File(MatrixExporter.ToCsv(model), "text/csv", reportName + ".csv");
                case "docx":
                    var (wordOrientation, wordHtml) = MatrixExporter.ToWordHtml(model, pageSize, pageOrientation);
                    var word = await DotNetReportHelper.GetWordFile(null, null, reportName, pageSize: pageSize, pageOrientation: wordOrientation, filterDetailsText: filterDetailsText,
                        headerHtml: headerHtml, footerHtml: footerHtml, headerEveryPage: headerEveryPage, footerEveryPage: footerEveryPage,
                        currentUserName: currentUserName, currentUserRoles: currentUserRoles,
                        customHtml: wordHtml, hideReportName: hideReportName);
                    return File(word, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", reportName + ".docx");
                case "pdf":
                    var html = MatrixExporter.ToPdfHtml(model, reportName, reportDescription, filterDetailsText, hideReportName,
                        DotNetReportHelper.SubstituteHtmlPlaceholders(headerHtml, currentUserName, currentUserRoles, 1, 1, reportName: reportName),
                        DotNetReportHelper.SubstituteHtmlPlaceholders(footerHtml, currentUserName, currentUserRoles, 1, 1, reportName: reportName));
                    return File(await DotNetReportHelper.GetPdfFromHtml(html, pageSize, pageOrientation), "application/pdf", reportName + ".pdf");
                default:
                    return BadRequest("Unknown export format");
            }
        }

        [HttpPost]
        public async Task<IActionResult> DownloadCsv(
            [FromForm] string reportSql,
            [FromForm] string connectKey,
            [FromForm] string reportName,
            [FromForm] bool allExpanded,
            [FromForm] string expandSqls,
            [FromForm] string chartData = null,
            [FromForm] string columnDetails = null,
            [FromForm] bool includeSubtotal = false,
            [FromForm] bool pivot = false,
            [FromForm] string pivotColumn = null,
            [FromForm] string pivotFunction = null,
            [FromForm] string userId = "",
            [FromForm] bool adminMode = false,
            [FromForm] string defaultDateFormat = null)
        {
            GetSettings(); // must be called directly here so CurrentDataFilters flows to RunReportApiCall
            reportSql = HttpUtility.HtmlDecode(reportSql);
            await ValidateAccess(userId, reportSql, adminMode: adminMode);
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var columns = columnDetails == null ? new List<ReportHeaderColumn>() : JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(columnDetails));

            var csv = await DotNetReportHelper.GetCSVFile(reportSql, HttpUtility.UrlDecode(connectKey), columns, includeSubtotal, expandSqls, pivot, pivotColumn, pivotFunction);

            Response.Headers.Add("content-disposition", "attachment; filename=" + HttpUtility.UrlDecode(reportName) + ".csv");
            Response.ContentType = "text/csv";

            return File(csv, "text/csv", reportName + ".csv");
        }
        [HttpPost]
        public async Task<IActionResult> DownloadXml(
            [FromForm] string reportSql,
            [FromForm] string connectKey,
            [FromForm] string reportName,
            [FromForm] string expandSqls = null,
            [FromForm] string pivotColumn = null,
            [FromForm] string pivotFunction = null,
            [FromForm] string userId = "",
            [FromForm] bool adminMode = false)
        {
            GetSettings(); // must be called directly here so CurrentDataFilters flows to RunReportApiCall
            reportSql = HttpUtility.HtmlDecode(reportSql);
            await ValidateAccess(userId, reportSql, adminMode: adminMode);
            string xml = await DotNetReportHelper.GetXmlFile(reportSql, HttpUtility.UrlDecode(connectKey), HttpUtility.UrlDecode(reportName), expandSqls, pivotColumn, pivotFunction);
            var data = System.Text.Encoding.UTF8.GetBytes(xml);
            Response.ContentType = "text/txt";
            return File(data, "text/txt", reportName + ".xml");
        }

        [HttpPost]
        public async Task<IActionResult> DownloadAllPdf([FromForm] string reportdata, [FromForm] string dashboardName = "CombinedReports", [FromForm] string defaultDateFormat = null)
        {
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var pdfBytesList = new List<byte[]>();
            var settings = GetSettings();
            var reports = reportdata != null ? JsonConvert.DeserializeObject<List<ExportReportModel>>(reportdata) : null;
            foreach (var report in reports)
            {
                if (!string.IsNullOrEmpty(report.matrixModel)) { pdfBytesList.Add(await MatrixDashboardFile(report, "pdf")); continue; }
                var pdf = await DotNetReportHelper.GetPdfFile(report.printUrl, report.reportId, HttpUtility.HtmlDecode(report.reportSql), HttpUtility.UrlDecode(report.connectKey), HttpUtility.UrlDecode(report.reportName), settings.UserId,
                    settings.ClientId, string.Join(",", settings.CurrentUserRole), JsonConvert.SerializeObject(settings.DataFilters), report.expandAll, report.expandSqls, report.pivotColumn, report.pivotFunction,pageSize:report.pageSize,pageOrientation:report.pageOrientation,subTotalMode:report.includeSubTotal,includeColumnTotal:report.includeColumnTotal);
                pdfBytesList.Add(pdf);
            }
            var combinedPdf = DotNetReportHelper.GetCombinePdfFile(pdfBytesList);
            var fileName = string.IsNullOrWhiteSpace(dashboardName) ? "CombinedReports" : dashboardName;
            return File(combinedPdf, "application/pdf", $"{fileName}.pdf");
        }

        [HttpPost]
        public async Task<IActionResult> DownloadAllPdfAlt([FromForm] string reportdata, [FromForm] string dashboardName = "CombinedReports", [FromForm] string defaultDateFormat = null)
        {
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var pdfBytesList = new List<byte[]>();
            var reports = reportdata != null ? JsonConvert.DeserializeObject<List<ExportReportModel>>(reportdata) : null;
            var settings = GetSettings();

            foreach (var report in reports)
            {
                if (!string.IsNullOrEmpty(report.matrixModel)) { pdfBytesList.Add(await MatrixDashboardFile(report, "pdf")); continue; }
                report.reportSql = HttpUtility.HtmlDecode(report.reportSql);
                report.chartData = HttpUtility.UrlDecode(report.chartData)?.Replace(" ", " +");
                await ValidateAccess(report.userId, report.reportSql);
                var columns = report.columnDetails == null ? new List<ReportHeaderColumn>() : JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(report.columnDetails));
                var onlyAndGroupInDetailColumns = string.IsNullOrEmpty(report.onlyAndGroupInColumnDetail) ? new List<ReportHeaderColumn>() : Newtonsoft.Json.JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(report.onlyAndGroupInColumnDetail));
                var pdf = await DotNetReportHelper.GetPdfFileAlt(report.reportSql, report.connectKey, HttpUtility.UrlDecode(report.reportName), report.chartData, report.expandAll, report.expandSqls, columns, report.includeSubTotal, report.pivot, report.pivotColumn, report.pivotFunction, report.pageSize, report.pageOrientation, reportDescription: HttpUtility.UrlDecode(report.reportDescription), onlyAndGroupInDetailColumns: onlyAndGroupInDetailColumns, reportType: report.reportType);
                pdfBytesList.Add(pdf);
            }
            var combinedPdf = DotNetReportHelper.GetCombinePdfFile(pdfBytesList);
            var fileName = string.IsNullOrWhiteSpace(dashboardName) ? "CombinedReports" : dashboardName;
            return File(combinedPdf, "application/pdf", $"{fileName}.pdf");
        }

        [HttpPost]
        public async Task<IActionResult> DownloadAllExcel([FromForm] string reportdata, [FromForm] string dashboardName = "CombinedReports", [FromForm] string defaultDateFormat = null)
        {
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var excelbyteList = new List<byte[]>();
            var reports = reportdata != null ? JsonConvert.DeserializeObject<List<ExportReportModel>>(reportdata) : null;
            var settings = GetSettings();

            foreach (var report in reports)
            {
                if (!string.IsNullOrEmpty(report.matrixModel)) { excelbyteList.Add(await MatrixDashboardFile(report, "xlsx")); continue; }
                report.reportSql = HttpUtility.HtmlDecode(report.reportSql);
                report.chartData = HttpUtility.UrlDecode(report.chartData)?.Replace(" ", " +");
                await ValidateAccess(report.userId, report.reportSql);
                var columns = report.columnDetails == null ? new List<ReportHeaderColumn>() : JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(report.columnDetails));
                var onlyAndGroupInDetailColumns = string.IsNullOrEmpty(report.onlyAndGroupInColumnDetail) ? new List<ReportHeaderColumn>() : JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(report.onlyAndGroupInColumnDetail));
                var excelreport = await DotNetReportHelper.GetExcelFile(report.reportSql, report.connectKey, HttpUtility.UrlDecode(report.reportName), report.chartData, report.expandAll,report.hasSubreports, HttpUtility.UrlDecode(report.expandSqls), columns, report.includeSubTotal, report.pivot, report.pivotColumn, report.pivotFunction, onlyAndGroupInDetailColumns);
                excelbyteList.Add(excelreport);
            }
            // Combine all Excel files into one workbook
            var combinedExcel = DotNetReportHelper.GetCombineExcelFile(excelbyteList, reports.Select(r => r.reportName).ToList());
            var fileName = string.IsNullOrWhiteSpace(dashboardName) ? "CombinedReports" : dashboardName;
            Response.Headers.Add("content-disposition", $"attachment; filename={fileName}.xlsx");
            Response.ContentType = "application/vnd.ms-excel";
            return File(combinedExcel, "application/vnd.ms-excel", $"{fileName}.xlsx");
        }

        [HttpPost]
        public async Task<IActionResult> DownloadAllWord([FromForm] string reportdata, [FromForm] string dashboardName = "CombinedReports", [FromForm] string defaultDateFormat = null)
        {
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var wordbyteList = new List<byte[]>();
            var ListofReports = reportdata != null ? JsonConvert.DeserializeObject<List<ExportReportModel>>(reportdata) : null;
            var settings = GetSettings();

            foreach (var report in ListofReports)
            {
                if (!string.IsNullOrEmpty(report.matrixModel)) { wordbyteList.Add(await MatrixDashboardFile(report, "docx")); continue; }
                report.reportSql = HttpUtility.HtmlDecode(report.reportSql);
                report.chartData = HttpUtility.UrlDecode(report.chartData)?.Replace(" ", " +");
                await ValidateAccess(report.userId, report.reportSql);
                var columns = report.columnDetails == null ? new List<ReportHeaderColumn>() : JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(report.columnDetails));
                var wordreport = await DotNetReportHelper.GetWordFile(report.reportSql, report.connectKey, HttpUtility.UrlDecode(report.reportName), report.chartData, report.expandAll, HttpUtility.UrlDecode(report.expandSqls), columns, report.includeSubTotal, report.pivot, report.pivotColumn, report.pivotFunction,report.pageSize,report.pageOrientation);
                wordbyteList.Add(wordreport);
            }
            var combinedWord = DotNetReportHelper.GetCombineWordFile(wordbyteList);
            var fileName = string.IsNullOrWhiteSpace(dashboardName) ? "CombinedReports" : dashboardName;
            Response.Headers.Add("content-disposition", $"attachment; filename={fileName}.docx");
            Response.ContentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            return File(combinedWord, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", $"{fileName}.docx");
        }

        // A matrix report in a dashboard export, rendered from the table the browser built
        private async Task<byte[]> MatrixDashboardFile(ExportReportModel report, string format)
        {
            var model = JsonConvert.DeserializeObject<MatrixExportModel>(report.matrixModel) ?? new MatrixExportModel();
            var name = HttpUtility.UrlDecode(report.reportName ?? "");
            if (string.IsNullOrWhiteSpace(name)) name = "Matrix";
            var description = HttpUtility.UrlDecode(report.reportDescription ?? "");
            switch (format)
            {
                case "xlsx":
                    return MatrixExporter.ToExcel(model, name, description, null, false);
                case "docx":
                    var (orientation, wordHtml) = MatrixExporter.ToWordHtml(model, report.pageSize, report.pageOrientation);
                    return await DotNetReportHelper.GetWordFile(null, null, name, pageSize: report.pageSize, pageOrientation: orientation, customHtml: wordHtml);
                default:
                    return await DotNetReportHelper.GetPdfFromHtml(MatrixExporter.ToPdfHtml(model, name, description, null, false, null, null), report.pageSize, report.pageOrientation);
            }
        }

    }

}
