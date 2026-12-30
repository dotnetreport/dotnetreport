using DocumentFormat.OpenXml.EMMA;
using ReportBuilder.Web.Models;
using System;
using System.Collections.Generic;
using System.Configuration;
using System.Data;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web;
using System.Web.Mvc;
using System.Web.Script.Serialization;
using JsonConvert = Newtonsoft.Json.JsonConvert;

namespace ReportBuilder.Web.Controllers
{
    public class DotNetReportApiController : Controller
    {
        public readonly static string dbtype = DbTypes.MS_SQL.ToString().Replace("_", " ");

        public DotNetReportSettings GetSettings()
        {
            DotNetReportHelper.dbtype = DbTypes.MS_SQL.ToDbString();

            var settings = new DotNetReportSettings
            {
                ApiUrl = ConfigurationManager.AppSettings["dotNetReport.apiUrl"],
                AccountApiToken = ConfigurationManager.AppSettings["dotNetReport.accountApiToken"], // Your Account Api Token from your http://dotnetreport.com Account
                DataConnectApiToken = DotNetReportHelper.CurrentDataConnect // Your Data Connect Api Token from your http://dotnetreport.com Account
            };

            // Populate the values below using your Application Roles/Claims if applicable
            settings.ClientId = "";  // You can pass your multi-tenant client id here to track their reports and folders
            settings.UserId = ""; // You can pass your current authenticated user id here to track their reports and folders            
            settings.UserName = "";
            settings.CurrentUserRole = new List<string>(); // Populate your current authenticated user's roles
            settings.UserIdForFilter=settings.UserId;
            settings.UserIdForSchedule = settings.UserId;
            settings.Users = new List<dynamic>() { }; // Populate all your application's user, ex  { "Jane", "John" } or { new { id="1", text="Jane" }, new { id="2", text="John" }}
            settings.UserRoles = new List<string>() { }; // Populate all your application's user roles, ex  { "Admin", "Normal" }
            settings.ClientIds = new List<string>() { }; // Populate all your application's client/tenant ids, ex  { "ACME", "CONTOSO" }
            settings.CanUseAdminMode = true; // Set to true only if current user can use Admin mode to setup reports, dashboard and schema
            settings.Permissions = new List<string>(); // optional, ex { DotNetReportPermissions.ManageAccess }
            settings.DataFilters = new { }; // add global data filters to apply as needed https://dotnetreport.com/kb/docs/advance-topics/global-filters/

            // View Only wins over Admin Mode
            if (GetUserPermissions(settings).Contains(DotNetReportPermissions.ViewOnly)) settings.CanUseAdminMode = false;

            DotNetReportHelper.CurrentDataFilters = JsonConvert.SerializeObject(settings.DataFilters);

            return settings;
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public JsonResult GetLookupList(string lookupSql, string connectKey, string token = "")
        {
            var qry = new SqlQuery();
            var sql = DotNetReportHelper.Decrypt(lookupSql);
            if (sql.StartsWith("{\"sql\""))
            {
                qry = JsonConvert.DeserializeObject<SqlQuery>(sql);
                sql = qry.sql;
                DotNetReportHelper.dbtype = qry.dbType;
            }

            // Uncomment if you want to restrict max records returned
            sql = sql.Substring(0, 0) + "SELECT DISTINCT TOP 500 " + sql.Substring(0 + "SELECT ".Length);
            string tokenvalue = token;
            string lastToken = "";
            if (sql.Contains("{{token}}"))
            {
                tokenvalue = Uri.UnescapeDataString(tokenvalue);
                if (!string.IsNullOrWhiteSpace(tokenvalue))
                {
                    var parts = token
                        .Split(',', (char)StringSplitOptions.RemoveEmptyEntries);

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

            var connectionString = DotNetReportHelper.GetConnectionString(connectKey);
            IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(DotNetReportHelper.dbtype);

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

            return Json(data, JsonRequestBehavior.AllowGet);
        }

        public class PostReportApiCallMode
        {
            public string method { get; set; }
            public string headerJson { get; set; } = "";
            public bool useReportHeader { get; set; }
            public string headerClientId { get; set; } = "";
            public int id { get; set; }
            public string name { get; set; } = "";
            public bool isDefault { get; set; }
            public string footerJson { get; set; } = "";
            public bool useReportFooter { get; set; }
            public string footerClientId { get; set; } = "";
            public bool includeOnEveryPage { get; set; }
            public string userId { get; set; } = "";
            public bool adminMode { get; set; }

        }

        public class SaveExportSessionRequest
        {
            public string clientId { get; set; }
            public string userId { get; set; }
            public string currentUserRole { get; set; } // comma separated
            public string dataFilters { get; set; } // json string
            public int reportId { get; set; }
            public string reportSql { get; set; }
            public string connectKey { get; set; }
        }

        // Allow Anonymous by design for hosts serving views from a separate project. Caller must be authenticated,
        // or send dotNetReport.exportSessionKey server-to-server. 
        [HttpPost]
        [AllowAnonymous]
        public async Task<ActionResult> SaveExportSession(SaveExportSessionRequest data)
        {
            DotNetReportSettings settings;

            if (User?.Identity?.IsAuthenticated == true)
            {
                settings = GetSettings();
            }
            else
            {
                if (!IsValidExportSessionKey(Request.Headers["X-DotNetReport-Export-Key"]))
                {
                    Response.StatusCode = (int)HttpStatusCode.Unauthorized;
                    Response.SuppressFormsAuthenticationRedirect = true;
                    Response.TrySkipIisCustomErrors = true;
                    return Json(new { Message = "Export sessions can only be created by an authenticated user or a host supplying dotNetReport.exportSessionKey" }, JsonRequestBehavior.AllowGet);
                }

                settings = new DotNetReportSettings
                {
                    ClientId = HttpUtility.HtmlDecode(data?.clientId ?? ""),
                    UserId = HttpUtility.HtmlDecode(data?.userId ?? ""),
                    CurrentUserRole = HttpUtility.HtmlDecode(data?.currentUserRole ?? "")
                        .Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries)
                        .ToList(),
                    DataFilters = string.IsNullOrEmpty(data?.dataFilters)
                        ? new { }
                        : JsonSerializer.Deserialize<object>(HttpUtility.HtmlDecode(data.dataFilters)) ?? new { }
                };
            }

            var exportId = ExportSessionStore.Save(settings);
            return Json(exportId, JsonRequestBehavior.AllowGet);

        }

        private static bool IsValidExportSessionKey(string providedKey)
        {
            var exportKey = DotNetReportHelper.GetSetting("exportSessionKey");
            if (string.IsNullOrEmpty(exportKey) || string.IsNullOrEmpty(providedKey)) return false;

            using (var sha = System.Security.Cryptography.SHA256.Create())
            {
                return sha.ComputeHash(Encoding.UTF8.GetBytes(exportKey)).SequenceEqual(sha.ComputeHash(Encoding.UTF8.GetBytes(providedKey)));
            }
        }

        [AllowAnonymous]
        public async Task<JsonResult> CallReportApiUnAuth(string method, string model, string exportId)
        {
            var settings = ExportSessionStore.Get(exportId);
            if (settings == null)
                throw new Exception("Unauthorized");
            settings.ApiUrl = ConfigurationManager.AppSettings["dotNetReport.apiUrl"];
            settings.AccountApiToken = ConfigurationManager.AppSettings["dotNetReport.accountApiToken"];
            settings.DataConnectApiToken = DotNetReportHelper.CurrentDataConnect;
            settings.CanUseAdminMode = true;
            DotNetReportHelper.CurrentDataFilters = JsonConvert.SerializeObject(settings.DataFilters ?? new { });
            return await ExecuteCallReportApi(method, model, null, settings);
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<JsonResult> PostReportApi(PostReportApiCallMode data)
        {
            string method = data.method;
            return await CallReportApi(method, JsonConvert.SerializeObject(data), data.userId);
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<JsonResult> RunReportApi(DotNetReportApiCall data)
        {
            return await CallReportApi(data.Method, (new JavaScriptSerializer()).Serialize(data), data.userId);
        }
        public class ReportApiCallModel
        {
            public string method { get; set; }
            public string model { get; set; }
            public string userId { get; set; }
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<JsonResult> CallPostReportApi(ReportApiCallModel data)
        {
            return await CallReportApi(data.method, data.model, data.userId);
        }

        [HttpPost]
        public async Task<JsonResult> CallReportApi(ReportApiCallModel data)
        {
            return await CallReportApi(data.method, data.model, data.userId);
        }
         
        [HttpGet]
        public async Task<JsonResult> CallReportApi(string method, string model, string userId = "")
        {
            var settings = GetSettings();
            if (!string.IsNullOrEmpty(settings.UserId) && settings.UserId != userId)
            {
                throw new Exception("User context mismatch");
            }
            try
            {
                return string.IsNullOrEmpty(method) || string.IsNullOrEmpty(model) ? Json(new { }, JsonRequestBehavior.AllowGet) : await ExecuteCallReportApi(method, model, userId, settings);
            }
            catch (HttpRequestException ex) when (IsApiUnreachable(ex))
            {
                return ApiUnavailable();
            }
        }

        // no response at all, so the API service isn't running or the url is wrong
        private static bool IsApiUnreachable(Exception ex) => ex.InnerException is WebException;

        private JsonResult ApiUnavailable()
        {
            var settings = GetSettings();
            return StatusJson(503, new { Message = "Can't reach the Dotnet Report API service" + (settings.CanUseAdminMode ? " at " + settings.ApiUrl : "") + ". Please make sure it's running." });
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
        [NonAction]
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
                    var content = new FormUrlEncodedContent(new[]
                    {
                        new KeyValuePair<string, string>("account", settings.AccountApiToken),
                        new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken),
                        new KeyValuePair<string, string>("clientId", settings.ClientId ?? ""),
                        new KeyValuePair<string, string>("userId", settings.UserId ?? ""),
                        new KeyValuePair<string, string>("userRole", roles),
                        new KeyValuePair<string, string>("userPermissions", string.Join(",", codePermissions))
                    });
                    // off the request thread, so the blocking wait can't deadlock
                    var response = Task.Run(() => client.PostAsync(new Uri(settings.ApiUrl + "/ReportApi/GetUserPermissions"), content)).Result;
                    if (response.IsSuccessStatusCode)
                    {
                        var result = JsonConvert.DeserializeObject<UserPermissionsResult>(Task.Run(() => response.Content.ReadAsStringAsync()).Result);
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

        private static string WithoutDataDrivenSql(string json)
        {
            try
            {
                var node = Newtonsoft.Json.Linq.JToken.Parse(json);
                var root = node is Newtonsoft.Json.Linq.JObject o && o["d"] is Newtonsoft.Json.Linq.JObject d ? d : node as Newtonsoft.Json.Linq.JObject;
                if (root?["result"] is Newtonsoft.Json.Linq.JObject r) root = r;
                if (root?["queries"] is Newtonsoft.Json.Linq.JArray queries)
                {
                    foreach (var q in queries.OfType<Newtonsoft.Json.Linq.JObject>())
                    {
                        foreach (var k in q.Properties().Select(p => p.Name).Where(k => string.Equals(k, "sqlQuery", StringComparison.OrdinalIgnoreCase)).ToList())
                            q.Remove(k);
                    }
                    return node.ToString(Newtonsoft.Json.Formatting.None);
                }
                return json;
            }
            catch
            {
                return "{\"queries\":[]}";
            }
        }

        private class UserPermissionsResult
        {
            public List<string> permissions { get; set; }
        }

        private JsonResult StatusJson(int statusCode, object value)
        {
            Response.StatusCode = statusCode;
            Response.TrySkipIisCustomErrors = true;
            return Json(value, JsonRequestBehavior.AllowGet);
        }

        private async Task<JsonResult> ExecuteCallReportApi(string method, string model, string userId, DotNetReportSettings settings = null)
        {
            try
            {
                using (var client = new HttpClient())
                {
                    settings = settings ?? GetSettings();

                    var methodName = (method ?? "").Trim();
                    // Only plain /ReportApi/Name, so the lists below can't be side-stepped
                    if (!Regex.IsMatch(methodName, "^/ReportApi/[A-Za-z0-9_]+$", RegexOptions.IgnoreCase))
                    {
                        return StatusJson(400, new { result = "Invalid method" });
                    }
                    if (ServerOnlyApiMethods.Contains(methodName, StringComparer.OrdinalIgnoreCase))
                    {
                        return StatusJson(403, new { result = "You are not authorized to perform this action" });
                    }
                    if (!settings.CanUseAdminMode && AdminOnlyApiMethods.Contains(methodName, StringComparer.OrdinalIgnoreCase))
                    {
                        return StatusJson(403, new { result = "You are not authorized to perform this action" });
                    }
                    if (!settings.CanUseAdminMode && PermissionApiMethods.TryGetValue(methodName, out var requiredPermission)
                        && !GetUserPermissions(settings).Contains(requiredPermission))
                    {
                        return StatusJson(403, new { result = "You are not authorized to perform this action" });
                    }

                    // View Only: run reports, never change anything
                    var viewOnly = GetUserPermissions(settings).Contains(DotNetReportPermissions.ViewOnly);
                    if (viewOnly && methodName.Equals("/ReportApi/UpdateReportColumnWidth", StringComparison.OrdinalIgnoreCase))
                    {
                        return Json(new { }, JsonRequestBehavior.AllowGet); // resizing a column while viewing, nothing is saved
                    }
                    if (viewOnly && DotNetReportPermissions.IsChangeMethod(methodName))
                    {
                        return StatusJson(403, new { result = "You have view only access" });
                    }
                    var requestData = new Dictionary<string, object>
                    {
                        { "account", settings.AccountApiToken },
                        { "dataConnect", settings.DataConnectApiToken },
                        { "clientId", settings.ClientId },
                        { "userId", settings.UserId },
                        { "userIdForSchedule", settings.UserIdForSchedule },
                        { "userIdForFilter", settings.UserIdForFilter },
                        { "userRole", string.Join(",", settings.CurrentUserRole) },
                        { "dataFilters", JsonConvert.SerializeObject(settings.DataFilters) },
                        { "useParameters", DotNetReportHelper.dbtype=="MS SQL" ? "true" : "false" },
                        // so the Api can check permissions
                        { "userPermissions", string.Join(",", settings.Permissions ?? new List<string>()) },
                        { "enforcePermissions", "true" }
                    };

                    var data = JsonConvert.DeserializeObject<Dictionary<string, dynamic>>(model);
                    if (methodName.Equals("/ReportApi/ChangeAccountSettings", StringComparison.OrdinalIgnoreCase)
                        && data.TryGetValue("settings", out var accountSettings) && (object)accountSettings is string accountSettingsJson)
                    {
                        data["settings"] = WithoutEmailSettings(accountSettingsJson);
                    }
                    var includeSql = settings.CanUseAdminMode && data.ContainsKey("includeSql")
                        && string.Equals(Convert.ToString((object)data["includeSql"]), "true", StringComparison.OrdinalIgnoreCase);
                    var adminMode = false; var dashboardId = 0; var folderId = 0; var reportId = 0;
                    foreach (var key in data.Keys)
                    {
                        if (string.Equals(key, "includeSql", StringComparison.OrdinalIgnoreCase)) continue;
                        if (key == "dataConnect" && data[key] != null)
                        {
                            requestData["dataConnect"] = data[key];
                            continue;
                        }
                        if (key == "account" && data[key] != null)
                        {
                            requestData["account"] = data[key];
                            continue;
                        }
                        // the Api ignores case
                        if (ServerOnlyApiKeys.Contains(key, StringComparer.OrdinalIgnoreCase)) continue;
                        if (string.Equals(key, "adminMode", StringComparison.OrdinalIgnoreCase))
                        {
                            if (settings.CanUseAdminMode && bool.TryParse(Convert.ToString((object)data[key]), out bool am))
                            {
                                adminMode = am;
                                requestData["adminMode"] = am;
                            }
                            continue;
                        }
                        if (viewOnly && string.Equals(key, "SaveReport", StringComparison.OrdinalIgnoreCase))
                        {
                            requestData[key] = false; // run without saving
                            continue;
                        }
                        requestData[key] = data[key];
                        if (string.Equals(key, "dashboardId", StringComparison.OrdinalIgnoreCase))
                        {
                            dashboardId = Convert.ToInt32(data[key]);
                        }
                        if (string.Equals(key, "folderId", StringComparison.OrdinalIgnoreCase))
                        {
                            folderId = Convert.ToInt32(data[key]);
                        }
                        if (string.Equals(key, "reportId", StringComparison.OrdinalIgnoreCase))
                        {
                            reportId = Convert.ToInt32(data[key]);
                        }
                    }

                    if (methodName.Equals("/ReportApi/RunReport", StringComparison.OrdinalIgnoreCase)
                        && data.TryGetValue("SaveReport", out var saveReport) && (object)saveReport is bool saving && saving)
                    {
                        requestData["userIdForFilter"] = "";
                    }

                    // the designer edits the report's filters, not the user's own
                    if (methodName.Equals("/ReportApi/LoadReport", StringComparison.OrdinalIgnoreCase)
                        && data.TryGetValue("reportFilters", out var reportFilters) && (object)reportFilters is bool forReport && forReport)
                    {
                        requestData["userIdForFilter"] = "";
                    }

                    if (methodName.Equals("/ReportApi/ChangeAccountSettings", StringComparison.OrdinalIgnoreCase)
                        && GivesViewOnlyTo(settings, data.TryGetValue("settings", out var posted) ? Convert.ToString((object)posted) : null))
                    {
                        return StatusJson(400, new { result = "You can't give View Only to yourself or a role you have, you would lose Admin Mode" });
                    }

                    if (!adminMode)
                    {
                        if (dashboardId > 0) await ValidateAccess(userId, dashboardId: dashboardId);
                        if (folderId > 0) await ValidateAccess(userId, folderId: folderId);
                        if (reportId > 0) await ValidateAccess(userId, reportId: reportId);
                    }

                    var jsonContent = JsonConvert.SerializeObject(requestData);
                    var content = new StringContent(jsonContent, Encoding.UTF8, "application/json");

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

                    // Set response status code
                    Response.StatusCode = (int)response.StatusCode;

                    return Json(new JavaScriptSerializer().Deserialize<dynamic>(stringContent), JsonRequestBehavior.AllowGet);
                }
            }
            catch (Exception ex)
            {
                throw ex;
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
        public ActionResult GetDataFilterKeys()
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode)
                return Json(new string[0], JsonRequestBehavior.AllowGet);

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
            return Json(keys, JsonRequestBehavior.AllowGet);
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<JsonResult> RunReport(RunReportParameters data)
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
        public async Task<JsonResult> RunMatrixReport()
        {
            var data = ReadMatrixRunParameters(Request.Unvalidated.Form);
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
                    }, showSql);
                    var model = response?.Data as DotNetReportResultModel;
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
            return new JsonResult { Data = result, MaxJsonLength = int.MaxValue, JsonRequestBehavior = JsonRequestBehavior.AllowGet };
        }

        // The browser posts jQuery's nested field names (levels[0][rows], valueAggregates[]), which MVC's binder doesn't read
        private static MatrixRunParameters ReadMatrixRunParameters(System.Collections.Specialized.NameValueCollection form)
        {
            int toInt(string v) => int.TryParse(v, out var i) ? i : 0;
            var data = new MatrixRunParameters
            {
                reportSql = form["reportSql"],
                connectKey = form["connectKey"],
                rowCount = toInt(form["rowCount"]),
                colCount = toInt(form["colCount"]),
                adminmode = string.Equals(form["adminmode"], "true", StringComparison.OrdinalIgnoreCase),
                valueAggregates = (form.GetValues("valueAggregates[]") ?? new string[0]).ToList()
            };
            for (var i = 0; form["levels[" + i + "][sql]"] != null; i++)
            {
                data.levels.Add(new MatrixLevelSql
                {
                    rows = toInt(form["levels[" + i + "][rows]"]),
                    cols = toInt(form["levels[" + i + "][cols]"]),
                    sql = form["levels[" + i + "][sql]"]
                });
            }
            return data;
        }

        [AllowAnonymous]
        [HttpPost]
        public async Task<JsonResult> RunReportUnAuth(string exportId,RunReportParameters data)
        {
            var sessionSettings = ExportSessionStore.Get(exportId);
            if (sessionSettings == null)
                throw new Exception("Unauthorized");
            if (!sessionSettings.CanUseAdminMode) data.adminmode = false;
            DotNetReportHelper.CurrentDataFilters = JsonConvert.SerializeObject(sessionSettings.DataFilters ?? new { });
            return await ExecuteRunReport(data, data.adminmode);
        }

        [HttpPost]
        [AllowAnonymous]
        public async Task<JsonResult> RunReportApiUnAuth(string exportId,DotNetReportApiCall data)
        {
            var settings = ExportSessionStore.Get(exportId);
            if (settings == null)
                throw new Exception("Unauthorized");

            settings.ApiUrl = ConfigurationManager.AppSettings["dotNetReport.apiUrl"];
            settings.AccountApiToken = ConfigurationManager.AppSettings["dotNetReport.accountApiToken"]; // Your Account Api Token from your http://dotnetreport.com Account
            settings.DataConnectApiToken = DotNetReportHelper.CurrentDataConnect; // Your Data Connect Api Token from your http://dotnetreport.com Account
            settings.CanUseAdminMode = true;
            DotNetReportHelper.CurrentDataFilters = JsonConvert.SerializeObject(settings.DataFilters ?? new { });
            return await ExecuteCallReportApi(data.Method, JsonConvert.SerializeObject(data), data.userId, settings);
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
        [NonAction]
        private async Task<JsonResult> ExecuteRunReport(RunReportParameters data, bool showSql = false)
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
                        qry = JsonConvert.DeserializeObject<SqlQuery>(sql);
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
                    var connectionString = DotNetReportHelper.GetConnectionString(connectKey);
                    IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(DotNetReportHelper.dbtype);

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
                    ReportDebug = Request.Url.Host.Contains("localhost"),
                    Pager = new DotNetReportPagerModel
                    {
                        CurrentPage = pageNumber,
                        PageSize = pageSize,
                        TotalRecords = totalRecords,
                        TotalPages = (int)(totalRecords == pageSize ? (totalRecords / pageSize) : (totalRecords / pageSize) + 1)
                    }
                };

                return new JsonResult()
                {
                    Data = model,
                    JsonRequestBehavior = JsonRequestBehavior.AllowGet,
                    MaxJsonLength = Int32.MaxValue
                };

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
                    ReportDebug = Request.Url.Host.Contains("localhost"),
                };

                return Json(model, JsonRequestBehavior.AllowGet);
            }
        }

        [AllowAnonymous]
        public async Task<JsonResult> RunReportLinkUnAuth(int reportId, int? filterId = null, string filterValue = "", bool adminMode = false, string exportId = "")
        {
            var model = new DotNetReportModel();
            var settings = ExportSessionStore.Get(exportId);
            if (settings == null)
                throw new Exception("Unauthorized");

            settings.ApiUrl = ConfigurationManager.AppSettings["dotNetReport.apiUrl"];
            settings.AccountApiToken = ConfigurationManager.AppSettings["dotNetReport.accountApiToken"]; // Your Account Api Token from your http://dotnetreport.com Account
            settings.DataConnectApiToken = DotNetReportHelper.CurrentDataConnect; // Your Data Connect Api Token from your http://dotnetreport.com Account
            settings.CanUseAdminMode = true;
            DotNetReportHelper.CurrentDataFilters = JsonConvert.SerializeObject(settings.DataFilters ?? new { });

            using (var client = new HttpClient())
            {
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
                    new KeyValuePair<string, string>("dataFilters", JsonConvert.SerializeObject(settings.DataFilters)),
                    new KeyValuePair<string, string>("useParameters", DotNetReportHelper.dbtype=="MS SQL" ? "true" : "false")
                });

                var response = await client.PostAsync(new Uri(settings.ApiUrl + $"/ReportApi/RunLinkedReport"), content);
                var stringContent = await response.Content.ReadAsStringAsync();

                model = JsonConvert.DeserializeObject<DotNetReportModel>(stringContent);

            }
            return Json(model, JsonRequestBehavior.AllowGet);
        }

        [HttpPost]       
        public async Task<JsonResult> RunReportLink(int reportId, int? filterId = null, string filterValue = "", bool adminMode = false)
        {
            var model = new DotNetReportModel();
            var settings = GetSettings();
            if (!settings.CanUseAdminMode) adminMode = false;
            await ValidateAccess(settings.UserId, reportId: reportId, adminMode: adminMode);

            using (var client = new HttpClient())
            {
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
                    new KeyValuePair<string, string>("dataFilters", JsonConvert.SerializeObject(settings.DataFilters)),
                    new KeyValuePair<string, string>("useParameters", DotNetReportHelper.dbtype=="MS SQL" ? "true" : "false")
                });

                var response = await client.PostAsync(new Uri(settings.ApiUrl + $"/ReportApi/RunLinkedReport"), content);
                var stringContent = await response.Content.ReadAsStringAsync();

                model = JsonConvert.DeserializeObject<DotNetReportModel>(stringContent);

            }

            return Json(model, JsonRequestBehavior.AllowGet);
        }
        private async Task<string> ResolveLinkedReportTemplate(int reportId, int filterId, bool adminMode = false)
        {
            var settings = GetSettings();
            using (var client = new HttpClient())
            {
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
                response.EnsureSuccessStatusCode();
                var stringContent = await response.Content.ReadAsStringAsync();
                var model = JsonSerializer.Deserialize<DotNetReportModel>(stringContent);
                if (model == null ||string.IsNullOrEmpty(model.ReportSql))
                {
                    return null;
                }
                return DotNetReportHelper.Decrypt(model.ReportSql);
            }
        }
        [HttpPost]
        public async Task<JsonResult> GetDashboards(bool adminMode = false)
        {
            try
            {
                var model = await GetDashboardsData(adminMode);
                return Json(model, JsonRequestBehavior.AllowGet);
            }
            catch (HttpRequestException ex) when (IsApiUnreachable(ex))
            {
                return ApiUnavailable();
            }
        }


        [HttpPost]
        public async Task<JsonResult> LoadSavedDashboard(int? id = null, bool adminMode = false)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode) adminMode = false;
            var model = new List<DotNetDasboardReportModel>();
            var dashboards = (await GetDashboardsData(adminMode));
            if (!id.HasValue && dashboards.Count > 0)
            {
                id = dashboards.First().Id;
            }

            ValidateAccess("", "", dashboardId: id.GetValueOrDefault());
            using (var client = new HttpClient())
            {
                var content = new FormUrlEncodedContent(new[]
                {
                    new KeyValuePair<string, string>("account", settings.AccountApiToken),
                    new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken),
                    new KeyValuePair<string, string>("clientId", settings.ClientId),
                    new KeyValuePair<string, string>("userId", settings.UserId),
                    new KeyValuePair<string, string>("userRole", String.Join(",", settings.CurrentUserRole)),
                    new KeyValuePair<string, string>("id", id.HasValue ? id.Value.ToString() : "0"),
                    new KeyValuePair<string, string>("adminMode", adminMode.ToString()),
                    new KeyValuePair<string, string>("dataFilters", JsonConvert.SerializeObject(settings.DataFilters))
                });

                var response = await client.PostAsync(new Uri(settings.ApiUrl + $"/ReportApi/LoadDashboardData"), content);
                var stringContent = await response.Content.ReadAsStringAsync();

                model = JsonConvert.DeserializeObject<List<DotNetDasboardReportModel>>(stringContent);
            }

            return Json(model);
        }

        private async Task<List<dynamic>> GetDashboardsData(bool adminMode = false)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode) adminMode = false;

            using (var client = new HttpClient())
            {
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

                var model = (new JavaScriptSerializer()).Deserialize<List<dynamic>>(stringContent);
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
            if (string.IsNullOrEmpty(settings.AccountApiToken)) return null;

            try
            {
                using (var client = new HttpClient())
                {
                    var content = new FormUrlEncodedContent(new[]
                    {
                        new KeyValuePair<string, string>("account", settings.AccountApiToken),
                        new KeyValuePair<string, string>("dataConnect", settings.DataConnectApiToken)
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
        public async Task<JsonResult> SendUserPasswordSetup(SendPasswordSetupCall data)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode)
                throw new Exception("Unauthorized");
            if (data == null || string.IsNullOrEmpty(data.email))
            {
                Response.StatusCode = 400;
                return Json(new { success = false, message = "Email is required" }, JsonRequestBehavior.AllowGet);
            }
            var portalUrl = ConfigurationManager.AppSettings["dotNetReport.portalUrl"]?? "https://dotnetreport.com/portal";
            var forgotUrl = portalUrl.TrimEnd('/') + "/Account/ForgotPassword";

            using (var handler = new HttpClientHandler { CookieContainer = new CookieContainer(), AllowAutoRedirect = false })
            using (var client = new HttpClient(handler))
            {
                var page = await client.GetAsync(forgotUrl);
                if (!page.IsSuccessStatusCode)
                {
                    Response.StatusCode = 400;
                    return Json(new { success = false, message = "Could not reach the Dotnet Report portal" }, JsonRequestBehavior.AllowGet);
                }
                var html = await page.Content.ReadAsStringAsync();
                var token = Regex.Match(html, @"name=""__RequestVerificationToken""[^>]*value=""([^""]+)""").Groups[1].Value;
                if (string.IsNullOrEmpty(token))
                    token = Regex.Match(html, @"value=""([^""]+)""[^>]*name=""__RequestVerificationToken""").Groups[1].Value;
                if (string.IsNullOrEmpty(token))
                {
                    Response.StatusCode = 400;
                    return Json(new { success = false, message = "Could not read the portal request token" }, JsonRequestBehavior.AllowGet);
                }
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
                {
                    Response.StatusCode = 400;
                    return Json(new { success = false, message = "Could not send the password setup email. Please verify the user has a valid email on the portal." }, JsonRequestBehavior.AllowGet);
                }
                return Json(new { success = true });
            }
        }

        public class SendPasswordSetupCall
        {
            public string email { get; set; }
        }

        [HttpGet]
        public async Task<JsonResult> PreviewEmailList(int id)
        {
            var settings = GetSettings();
            try
            {
                using (var client = new HttpClient())
                {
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
                        return Json(new { success = false, message = "Could not load the Email List." }, JsonRequestBehavior.AllowGet);

                    dynamic result = JsonConvert.DeserializeObject<dynamic>(stringContent);
                    string encryptedSql = result?.sql;
                    string connectKey = result?.connectKey;
                    if (string.IsNullOrEmpty(encryptedSql))
                        return Json(new { success = false, message = "This Email List has no query." }, JsonRequestBehavior.AllowGet);

                    var rows = await DotNetReportHelper.GetDataDrivenQueryRows(encryptedSql, connectKey);
                    var emails = DotNetReportHelper.ExtractEmailRecipients(rows);
                    var columns = rows == null ? new List<string>() : rows.Columns.Cast<System.Data.DataColumn>().Select(c => c.ColumnName).ToList();

                    return Json(new
                    {
                        success = true,
                        total = emails.Count,
                        rowCount = rows == null ? 0 : rows.Rows.Count,
                        columns = columns,
                        emails = emails.Take(200).ToList()
                    }, JsonRequestBehavior.AllowGet);
                }
            }
            catch (Exception ex)
            {
                Response.StatusCode = 500;
                return Json(new { ex.Message }, JsonRequestBehavior.AllowGet);
            }
        }

        public async Task<JsonResult> GetUsersAndRoles()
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
            if (userSource == "portal")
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

            return Json(new
            {
                noAccount = string.IsNullOrEmpty(settings.AccountApiToken) || settings.AccountApiToken == "Your Public Account Api Token",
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
        public async Task<JsonResult> GetSchemaFromSql(SchemaFromSqlCall data)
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
                    return StatusJson(403, new { Message = "You are not authorized to perform this action" });
                }
                data.value = decrypted;

                if (!DotNetReportHelper.IsReadOnlySelectSql(data.value, out var sqlReason))
                {
                    throw new Exception("Invalid SQL: " + sqlReason);
                }
                table.CustomTableSql = data.value;

                var connString = await DotNetReportHelper.GetConnectionString(DotNetReportHelper.GetConnection(data.dataConnectKey), false);
                IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(DotNetReportHelper.dbtype);
                table = await databaseConnection.GetSchemaFromSql(connString, table, data.value, data.dynamicColumns);

                return Json(table, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                Response.StatusCode = 500;
                return Json(new { ex.Message }, JsonRequestBehavior.AllowGet);
            }
        }


        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<ActionResult> GetPreviewFromSql(SchemaFromSqlCall data)
        {
            // Admin Mode only
            if (!GetSettings().CanUseAdminMode)
            {
                return StatusJson(403, new { Message = "You are not authorized to perform this action" });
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
                var connString = await DotNetReportHelper.GetConnectionString(DotNetReportHelper.GetConnection(data.dataConnectKey), false);
                IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(DotNetReportHelper.dbtype);
                var dtPaged = databaseConnection.ExecuteQuery(connString, sql);

                var model = new DotNetReportResultModel
                {
                    ReportData = DotNetReportHelper.DataTableToDotNetReportDataModel(dtPaged, fields),
                    ReportSql = sql,
                    ReportDebug = false,
                    Pager = new DotNetReportPagerModel
                    {
                        CurrentPage = pageNumber,
                        PageSize = pageSize,
                        TotalRecords = 100,
                        TotalPages = 1
                    }
                };

                return Json(model, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                var model = new DotNetReportResultModel
                {
                    ReportData = new DotNetReportDataModel(),
                    ReportSql = sql,
                    HasError = true,
                    Exception = ex.Message,
                    ReportDebug = false,
                };
                Response.StatusCode = 500;
                return Json(model, JsonRequestBehavior.AllowGet);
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

            if (sql.Contains("TOP"))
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

        [HttpGet]
        public async Task<ActionResult> GetAllTimezones()
        {
            try
            {
                var timeZones = GetTimezones(); // Call your existing GetTimezones method
                return Json(timeZones, JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                Response.StatusCode = 500;
                return Json(new { ex.Message }, JsonRequestBehavior.AllowGet);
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
        public async Task<JsonResult> BuildDynamicFunctions()
        {
            try
            {
                var settings = GetSettings();
                var functions = await DotNetReportHelper.GetApiFunctions();
                DynamicCodeRunner.BuildAssembly(functions);
                return Json(new
                {
                     success = true,
                });
            }
            catch (Exception ex)
            {
                Response.StatusCode = 500;
                return Json(new { ex.Message }, JsonRequestBehavior.AllowGet);
            }
        }

        //[Authorize(Roles="Administrator")]
        [HttpPost]
        public async Task<JsonResult> LoadSetupSchema(string databaseApiKey = "", bool onlyApi = false)
        {
            try
            {
                var settings = GetSettings();
                if (string.IsNullOrEmpty(settings.AccountApiToken))
                {
                    return Json(new
                    {
                        noAccount = true,
                    });
                }
                if (!settings.CanUseAdminMode)
                {
                    throw new Exception("Not Authorized to access this Resource");
                }

                var connect = DotNetReportHelper.GetConnection(databaseApiKey);
                IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(DotNetReportHelper.dbtype);
                var tables = new List<TableViewModel>();
                var procedures = new List<TableViewModel>();
                var functions = new List<CustomFunctionModel>();
                if (onlyApi)
                {
                    tables.AddRange(await DotNetReportHelper.GetApiTables(connect.AccountApiKey, connect.DatabaseApiKey, true));
                }
                else
                {
                    tables.AddRange(await databaseConnection.GetTables("TABLE", connect.AccountApiKey, connect.DatabaseApiKey));
                    tables.AddRange(await databaseConnection.GetTables("VIEW", connect.AccountApiKey, connect.DatabaseApiKey));
                }
                procedures.AddRange(await DotNetReportHelper.GetApiProcs(connect.AccountApiKey, connect.DatabaseApiKey));
                //functions.AddRange(await DotNetReportHelper.GetApiFunctions(connect.AccountApiKey, connect.DatabaseApiKey));

                var model = new ManageViewModel
                {
                    ApiUrl = connect.ApiUrl,
                    AccountApiKey = connect.AccountApiKey,
                    DatabaseApiKey = connect.DatabaseApiKey,
                    Tables = tables,
                    Procedures = procedures,
                    Functions = functions,
                    DbConfig = GetDbConfigForPage(connect.AccountApiKey, connect.DatabaseApiKey),
                    CurrentUserId = settings.UserId
                };

                return new JsonResult { Data = model, MaxJsonLength = int.MaxValue };
            }
            catch (HttpRequestException ex) when (IsApiUnreachable(ex))
            {
                return ApiUnavailable();
            }
            catch (Exception ex)
            {
                Response.StatusCode = 500;
                return Json(new { ex.Message }, JsonRequestBehavior.AllowGet);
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
        public JsonResult GetEmailSettings()
        {
            if (!GetSettings().CanUseAdminMode)
                return StatusJson(403, new { success = false, message = "You are not authorized to perform this action" });

            return Json(DotNetReportHelper.GetEmailSettings(maskSecrets: true), JsonRequestBehavior.AllowGet);
        }

        /// <summary>Saves the email settings in appsettings.dotnetreport.json on this server. Admin Mode only.</summary>
        [ValidateAntiForgeryToken]
        [HttpPost]
        public JsonResult SaveEmailSettings(DotNetReportEmailSettings model)
        {
            if (!GetSettings().CanUseAdminMode)
                return StatusJson(403, new { success = false, message = "You are not authorized to perform this action" });

            try
            {
                DotNetReportHelper.SaveEmailSettings(model ?? new DotNetReportEmailSettings());
                return Json(new { success = true });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = ex.Message });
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
        public async Task<JsonResult> SwitchWorkspace(SwitchWorkspaceCall data)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode)
                return StatusJson(403, new { success = false, message = "You are not authorized to perform this action" });

            var dataConnect = (data?.dataConnect ?? "").Trim();
            if (string.IsNullOrEmpty(dataConnect)) return Json(new { success = false, message = "Please choose a Workspace" });

            try
            {
                // Only a Workspace of this account, so the app can't be pointed at something else
                using (var client = new HttpClient())
                {
                    var response = await client.GetAsync($"{settings.ApiUrl}/ReportApi/GetDataConnectKey?account={Uri.EscapeDataString(settings.AccountApiToken ?? "")}&dataConnect={Uri.EscapeDataString(dataConnect)}");
                    if (!response.IsSuccessStatusCode) return Json(new { success = false, message = "That Workspace was not found in your account" });
                }

                DotNetReportHelper.SwitchWorkspace(dataConnect);
                ClearPermissionCache();
                return Json(new { success = true, message = "The app now uses this Workspace" });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = ex.Message });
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
        public async Task<JsonResult> SendTestEmail(SendTestEmailCall data)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode)
                return StatusJson(403, new { success = false, message = "You are not authorized to perform this action" });

            var email = (data?.email ?? "").Trim();
            if (string.IsNullOrEmpty(email)) return Json(new { success = false, message = "Email is required" });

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
                    await DotNetReportEmail.SendAsync(mail);
                }
                return Json(new { success = true });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = ex.Message });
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

            // A key in Web.config is read now, so a changed connection string shows straight away
            var key = saved["ConnectionKey"]?.ToString();
            var connectionString = string.IsNullOrEmpty(key) ? null : DotNetReportHelper.GetAppConnectionString(key, false);
            return DescribeConnectionString(string.IsNullOrEmpty(connectionString) ? saved["ConnectionString"]?.ToString() : connectionString);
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
        [ValidateAntiForgeryToken]
        [HttpPost]
        public JsonResult UpdateDbConnection(UpdateDbConnectionModel model)
        {
            var settings = GetSettings();
            if (!settings.CanUseAdminMode)
                return StatusJson(403, new { success = false, message = "You are not authorized to perform this action" });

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
                return Json(new
                {
                    success = true,
                    message = (model.testOnly ? "Connected to the database" : "Database connection saved") + (where == "" ? "" : " (" + where + ")"),
                    connectedServer = server,
                    connectedDatabase = database
                });
            }
            catch (Exception ex)
            {
                return Json(new { success = false, message = ex.Message });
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
        public async Task<JsonResult> SearchProcedure(SearchProcCall data)
        {
            try
            {
                string value = data.value; string accountKey = data.accountKey; string dataConnectKey = data.dataConnectKey;
                IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(DotNetReportHelper.dbtype);

                return Json(await databaseConnection.GetSearchProcedure(value, accountKey, dataConnectKey), JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                Response.StatusCode = 500;
                return Json(new { ex.Message }, JsonRequestBehavior.AllowGet);
            }
        }

        public class DatabaseRelationsCall
        {
            public string accountKey { get; set; }
            public string dataConnectKey { get; set; }
        }

        [ValidateAntiForgeryToken]
        [HttpPost]
        public async Task<JsonResult> GetDatabaseRelations(DatabaseRelationsCall data)
        {
            try
            {
                var settings = GetSettings();
                if (!settings.CanUseAdminMode) throw new Exception("Not Authorized to access this Resource");

                IDatabaseConnection databaseConnection = DatabaseConnectionFactory.GetConnection(DotNetReportHelper.dbtype);
                return Json(await databaseConnection.GetForeignKeys(data.dataConnectKey), JsonRequestBehavior.AllowGet);
            }
            catch (Exception ex)
            {
                Response.StatusCode = 500;
                return Json(new { ex.Message }, JsonRequestBehavior.AllowGet);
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
        public async Task<ActionResult> DownloadExcel(
            string reportSql,
            string connectKey,
            string reportName, 
            bool allExpanded,
            bool hasSubreports,
            string expandSqls,
            string chartData = null,
            string columnDetails = null,
            bool includeSubtotal = false,
            bool pivot = false,
            string pivotColumn = null,
            string pivotFunction = null,
            string onlyAndGroupInColumnDetail = null,
            bool isSubReport = false,
            string userId = "",
            bool adminMode = false,
            bool subTotalPerGroup = false,
            string totalRowFormat = "row",
            string filterDetailsText = null,
            string defaultDateFormat = null,
            string outerGroupLayout = null,
            bool outerGroupPageBreak = false,
            string outerGroupBandStyles = null,
            string headerStyle = null,
            bool hideReportName = false)
        {
            var settings = GetSettings();
            if (!string.IsNullOrEmpty(settings.UserId) && settings.UserId != userId)
            {
                throw new Exception("User context mismatch");
            }
            reportSql = HttpUtility.HtmlDecode(reportSql);
            await ValidateAccess(userId, reportSql, adminMode: adminMode);
            chartData = HttpUtility.UrlDecode(chartData);
            chartData = chartData?.Replace(" ", " +");
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var columns = string.IsNullOrEmpty(columnDetails) ? new List<ReportHeaderColumn>() : Newtonsoft.Json.JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(columnDetails));
            var onlyAndGroupInDetailColumns = string.IsNullOrEmpty(onlyAndGroupInColumnDetail) ? new List<ReportHeaderColumn>() : Newtonsoft.Json.JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(onlyAndGroupInColumnDetail));
            Func<int, int, bool, Task<string>> linkedReportResolver = hasSubreports ? new Func<int, int, bool, Task<string>>((reportId, filterId, isAdmin) => ResolveLinkedReportTemplate(reportId, filterId, adminMode)) : null; 
            var excel = await DotNetReportHelper.GetExcelFile(reportSql, connectKey, HttpUtility.UrlDecode(reportName), chartData, allExpanded, hasSubreports, HttpUtility.UrlDecode(expandSqls), columns, includeSubtotal, pivot, pivotColumn, pivotFunction, onlyAndGroupInDetailColumns, isSubReport, subTotalPerGroup, totalRowFormat, HttpUtility.UrlDecode(filterDetailsText), linkedReportResolver, outerGroupLayout: outerGroupLayout, outerGroupPageBreak: outerGroupPageBreak,
                bandStyles: string.IsNullOrEmpty(outerGroupBandStyles) ? null : Newtonsoft.Json.JsonConvert.DeserializeObject<List<NestedBandStyle>>(outerGroupBandStyles),
                headerStyle: string.IsNullOrEmpty(headerStyle) ? null : Newtonsoft.Json.JsonConvert.DeserializeObject<NestedBandStyle>(headerStyle),
                hideReportName: hideReportName);
            Response.Headers.Add("content-disposition", "attachment; filename=" + reportName + ".xlsx");
            Response.ContentType = "application/vnd.ms-excel";
            Response.BinaryWrite(excel);
            Response.End();
            return File(excel, "application/vnd.ms-excel", reportName + ".xlsx");
        }

        [HttpPost]
        public async Task<ActionResult> DownloadPdf(
            bool adminMode,
            string printUrl,
            int reportId,
            string reportSql,
            string connectKey,
            string reportName,
            bool expandAll,
            string expandSqls = null,
            string pivotColumn = null,
            string pivotFunction = null,
            bool debug = false,
            string pageSize = "",
            string pageOrientation = "",
            bool includeSubTotal = false,
            bool includeColumnTotal = false,
            string userId = "",
            bool isSubreport = false,
            int pageNumber = 1,
            int currentPageSize = 1,
            string defaultDateFormat = null)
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
        public async Task<ActionResult> DownloadPdfAlt(
           string reportSql,
           string connectKey,
           string reportName,
           bool allExpanded,
           string expandSqls,
           string onlyAndGroupInColumnDetail = null,
           string chartData = null,
           string columnDetails = null,
           bool includeSubtotal = false,
           bool pivot = false,
           string pivotColumn = null,
           string pivotFunction = null,
           string pageSize = "",
           string pageOrientation = "",
           string userId = "",
           bool adminMode = false,
           bool subTotalPerGroup = false,
           string filterDetailsText = null,
           string reportDescription = null,
           string defaultDateFormat = null,
           string reportType = null,
           string outerGroupLayout = null,
           bool outerGroupPageBreak = false,
           string outerGroupBandStyles = null,
           string headerStyle = null,
           string groupHeadingStyle = null)
           {
            var settings = GetSettings();
            if (!string.IsNullOrEmpty(settings.UserId) && settings.UserId != userId)
            {
                throw new Exception("User context mismatch");
            }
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
        public async Task<ActionResult> DownloadWord(
            string reportSql,
            string connectKey,
            string reportName,
            bool allExpanded,
            string expandSqls,
            string chartData = null,
            string columnDetails = null,
            bool includeSubtotal = false,
            bool pivot = false,
            string pivotColumn = null,
            string pivotFunction = null,
            string pageSize = "",
            string pageOrientation = "",
            string userId = "",
            bool adminMode = false,
            string filterDetailsText = null,
            string headerHtml = null,
            string footerHtml = null,
            bool headerEveryPage = false,
            bool footerEveryPage = false,
            string currentUserName = null,
            string currentUserRoles = null,
            string customHtml = null,
            string defaultDateFormat = null,
            string headerStyle = null,
            bool hideReportName = false,
            string outerGroupLayout = null,
            bool outerGroupPageBreak = false,
            string outerGroupBandStyles = null,
            bool subTotalPerGroup = false,
           string printUrl = null,
           int reportId = 0,
           string reportType = null)
        {
            var settings = GetSettings();
            if (!string.IsNullOrEmpty(settings.UserId) && settings.UserId != userId)
            {
                throw new Exception("User context mismatch");
            }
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
                Response.BinaryWrite(word);
                Response.End();
                return File(word, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", reportName + ".docx");
        }       

        // Matrix exports: the browser sends the table as shown (or fully expanded); no query runs here
        [HttpPost]
        public async Task<ActionResult> DownloadMatrix(
            string format,
            string matrixModel,
            string reportName,
            string reportDescription = null,
            bool hideReportName = false,
            string filterDetailsText = null,
            string pageSize = "",
            string pageOrientation = "",
            string headerHtml = null,
            string footerHtml = null,
            bool headerEveryPage = false,
            bool footerEveryPage = false,
            string currentUserName = null,
            string currentUserRoles = null)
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
                    return new HttpStatusCodeResult(HttpStatusCode.BadRequest, "Unknown export format");
            }
        }

        [HttpPost]
        public async Task<ActionResult> DownloadCsv(
            string reportSql,
            string connectKey,
            string reportName,
            bool allExpanded,
            string expandSqls,
            string chartData = null,
            string columnDetails = null,
            bool includeSubtotal = false,
            bool pivot = false,
            string pivotColumn = null,
            string pivotFunction = null,
            string userId = "",
            bool adminMode = false,
            string defaultDateFormat = null)
        {
            var settings = GetSettings();
            if (!string.IsNullOrEmpty(settings.UserId) && settings.UserId != userId)
            {
                throw new Exception("User context mismatch");
            }
            reportSql = HttpUtility.HtmlDecode(reportSql);
            await ValidateAccess(userId, reportSql, adminMode: adminMode);
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var columns = columnDetails == null ? new List<ReportHeaderColumn>() : JsonConvert.DeserializeObject<List<ReportHeaderColumn>>(HttpUtility.UrlDecode(columnDetails));

            var csv = await DotNetReportHelper.GetCSVFile(reportSql, HttpUtility.UrlDecode(connectKey), columns, includeSubtotal, expandSqls, pivot, pivotColumn, pivotFunction);

            Response.ClearContent();
            Response.AddHeader("content-disposition", "attachment; filename=" + HttpUtility.UrlDecode(reportName) + ".csv");
            Response.ContentType = "text/csv";
            Response.BinaryWrite(csv);
            Response.End();
            return File(csv, "text/csv", reportName + ".csv");
        }
        [HttpPost]
        public async Task<ActionResult> DownloadXml(
            string reportSql,
            string connectKey,
            string reportName,
            string expandSqls = null,
            string pivotColumn = null,
            string pivotFunction = null,
            string userId = "",
            bool adminMode = false)
        {
            var settings = GetSettings();
            if (!string.IsNullOrEmpty(settings.UserId) && settings.UserId != userId)
            {
                throw new Exception("User context mismatch");
            }
            reportSql = HttpUtility.HtmlDecode(reportSql);
            await ValidateAccess(userId, reportSql, adminMode: adminMode);
            string xml = await DotNetReportHelper.GetXmlFile(reportSql, HttpUtility.UrlDecode(connectKey), HttpUtility.UrlDecode(reportName), expandSqls, pivotColumn, pivotFunction);
            var data = System.Text.Encoding.UTF8.GetBytes(xml);
            Response.AddHeader("content-disposition", "attachment; filename=" + HttpUtility.UrlDecode(reportName) + ".xml");
            Response.ContentType = "application/octet-stream";
            Response.Write(xml);
            Response.End();
            return File(data, "text/txt", reportName + ".xml");
        }

        [HttpPost]
        public async Task<ActionResult> DownloadAllPdf(string reportdata, string dashboardName = "CombinedReports",string defaultDateFormat = null)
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
        public async Task<ActionResult> DownloadAllPdfAlt(string reportdata, string dashboardName = "CombinedReports",string defaultDateFormat = null)
        {
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var pdfBytesList = new List<byte[]>();
            var reports = reportdata != null ? JsonConvert.DeserializeObject<List<ExportReportModel>>(reportdata) : null;
            var settings = GetSettings();

            foreach (var report in reports)
            {
                if (!string.IsNullOrEmpty(settings.UserId) && settings.UserId != report.userId)
                {
                    throw new Exception("User context mismatch");
                }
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
        public async Task<ActionResult> DownloadAllExcel(string reportdata, string dashboardName = "CombinedReports",string defaultDateFormat = null)
        {
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var excelbyteList = new List<byte[]>();
            var reports = reportdata != null ? JsonConvert.DeserializeObject<List<ExportReportModel>>(reportdata) : null;
            var settings = GetSettings();

            foreach (var report in reports)
            {
                if (!string.IsNullOrEmpty(settings.UserId) && settings.UserId != report.userId)
                {
                    throw new Exception("User context mismatch");
                }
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
            Response.AddHeader("content-disposition", $"attachment; filename={fileName}.xlsx");
            Response.ClearContent();

            Response.ContentType = "application/vnd.ms-excel";
            Response.BinaryWrite(combinedExcel);
            Response.End();
            return File(combinedExcel, "application/vnd.ms-excel", $"{fileName}.xlsx");
        }

        [HttpPost]
        public async Task<ActionResult> DownloadAllWord(string reportdata, string dashboardName = "CombinedReports",string defaultDateFormat = null)
        {
            DotNetReportHelper.defaultDateFormat = string.IsNullOrEmpty(defaultDateFormat) ? "United States" : defaultDateFormat;
            var wordbyteList = new List<byte[]>();
            var ListofReports = reportdata != null ? JsonConvert.DeserializeObject<List<ExportReportModel>>(reportdata) : null;
            var settings = GetSettings();

            foreach (var report in ListofReports)
            {
                if (!string.IsNullOrEmpty(settings.UserId) && settings.UserId != report.userId)
                {
                    throw new Exception("User context mismatch");
                }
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
            Response.AddHeader("content-disposition", $"attachment; filename ={ fileName}.docx");
            Response.ContentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            Response.BinaryWrite(combinedWord);
            Response.End();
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