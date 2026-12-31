using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Quartz;
using Quartz.Impl;
using ReportBuilder.Web.Models;
using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;
using System.Net.Mail;

namespace ReportBuilder.Web.Jobs
{
    public class ReportSchedule
    {
        public int Id { get; set; } = 0;
        public string Schedule { get; set; }
        public string EmailTo { get; set; }
        public int? EmailQueryId { get; set; }
        public string Filters { get; set; }
        public string LastRun { get; set; }
        public DateTime? NextRun { get; set; }
        public string UserId { get; set; }
        public string Format { get; set; }
        public string DataFilters { get; set; }
        public string TimeZone { get; set; }
        public string SelectedPageSize { get; set; }
        public string SelectedPageOrientation { get; set; }
        public DateTime? ScheduleStart { get; set; }
        public DateTime? ScheduleEnd { get; set; }
        public void NormalizeFormat()
        {
            if (!string.IsNullOrEmpty(Format) && Format.Trim().StartsWith("{"))
            {
                try
                {
                    var formatObj = JsonConvert.DeserializeObject<FormatJson>(Format);
                    if (formatObj != null)
                    {
                        Format = formatObj.exportFormat;
                        SelectedPageSize = formatObj.size;
                        SelectedPageOrientation = formatObj.orientation;
                    }
                }
                catch
                {
                    // ignore if invalid json
                }
            }
        }
    }
    public class ReportWithSchedule
    {
        public int Id { get; set; }
        public int ReportId { get; set; }
        public int DashboardId { get; set; }
        public List<int> DashboardReports { get; set; } = new List<int>();
        public string Name { get; set; }
        public string Description { get; set; }
        public string DataConnectName { get; set; }
        public List<ReportSchedule> Schedules { get; set; }

    }
    // One report run and who it goes to. RowValues is the Email List row feeding mapped filters.
    public class RecipientRun
    {
        public List<string> Recipients { get; set; } = new List<string>();
        public string RowValues { get; set; } = "";
    }

    public class FormatJson
    {
        public string exportFormat { get; set; }
        public string size { get; set; }
        public string orientation { get; set; }
    }
    public class JobScheduler
    {
        private static string _webAppRootUrl;
        public static string WebAppRootUrl
        {
            get { return (string.IsNullOrEmpty(_webAppRootUrl) ? DotNetReportHelper.WebAppRootUrl : _webAppRootUrl).TrimEnd('/'); }
            set { _webAppRootUrl = value; }
        }
        public static async void Start()
        {
            var schedulerFactory = new StdSchedulerFactory();
            var scheduler = await schedulerFactory.GetScheduler();
            await scheduler.Start();

            IJobDetail job = JobBuilder.Create<DotNetReportJob>()
                                       .WithIdentity("DotNetReportJob")
                                       .StoreDurably()
                                       .Build();

            ITrigger trigger = TriggerBuilder.Create()
                .WithIdentity("DotNetReportJobTrigger")
                .StartNow()
                .WithSimpleSchedule(s => s.WithIntervalInSeconds(60 * 5).RepeatForever())
                .Build();

            await scheduler.ScheduleJob(job, trigger);

        }
    }

    [DisallowConcurrentExecution]
    public class DotNetReportJob : IJob
    {
        private readonly IConfiguration _configuration;
        public readonly static string _configFileName = "appsettings.dotnetreport.json";

        public DotNetReportJob()
        {
            _configuration = DotNetReportHelper.StaticConfig;
        }

        #region Schedule diagnostics
        private static readonly object _diagLock = new object();
        private static DateTime? _lastPassStartUtc;
        private static bool? _diagEnabled;

        private static bool DiagEnabled
        {
            get
            {
                try { return _diagEnabled ??= DotNetReportHelper.StaticConfig.GetValue<bool>("dotNetReport:scheduleDiagnostics"); }
                catch { _diagEnabled = false; return false; }
            }
        }

        private static void DiagLog(string message)
        {
            if (!DiagEnabled) return;
            try
            {
                var dir = Path.Combine(AppContext.BaseDirectory, "App_Data");
                Directory.CreateDirectory(dir);
                var file = Path.Combine(dir, $"schedule-diagnostics-{DateTime.UtcNow:yyyy-MM-dd}.log");
                var line = $"{DateTime.UtcNow:yyyy-MM-dd HH:mm:ss}Z  {message}{Environment.NewLine}";
                lock (_diagLock) { File.AppendAllText(file, line); }
            }
            catch { /* diagnostics must never break the job */ }
        }

        // Records a swallowed exception with type, message, and stack trace (incl. inner).
        private static void DiagLog(string context, Exception ex)
        {
            if (!DiagEnabled) return;
            var detail = $"{context} EXCEPTION: {ex.GetType().Name}: {ex.Message}\n    {ex.StackTrace}";
            if (ex.InnerException != null)
                detail += $"\n    INNER: {ex.InnerException.GetType().Name}: {ex.InnerException.Message}";
            DiagLog(detail);
        }
        #endregion

        private static bool HasChart(DotNetReportModel report)
        {
            if (report == null) return false;

            string reportType = report.ReportType == null ? "" : report.ReportType.ToLower();
            var hasChart = reportType == "bar" || reportType == "pie" || reportType == "line"
                || reportType == "combo" || reportType == "map" || reportType == "treemap";


            return hasChart && report.ShowDataWithGraph;
        }

        public (DateTime? NextRunLocal, bool ShouldRun, DateTime currentTimeInTargetTz) CalculateNextRun(
            string cron,
            string timeZoneId,
            string lastRunFromDb,
            DateTime? scheduleStart,
            DateTime? scheduleEnd,
            DateTime? currentTimeToTest = null,
            DateTime? lookBackFromUtc = null)
        {
            TimeZoneInfo targetTimeZone = !String.IsNullOrEmpty(timeZoneId)
                    ? TimeZoneInfo.FindSystemTimeZoneById(timeZoneId)
                    : TimeZoneInfo.Local;

            var chron = new CronExpression(cron);
            var utcNow = currentTimeToTest.HasValue ? DateTime.SpecifyKind(currentTimeToTest.Value, DateTimeKind.Utc) : DateTime.UtcNow;
            var lastRun = !String.IsNullOrEmpty(lastRunFromDb) ? Convert.ToDateTime(lastRunFromDb) : new DateTimeOffset(utcNow).AddMinutes(-10);
            var nextRun = chron.GetTimeAfter(lastRun);

            if (!String.IsNullOrEmpty(timeZoneId))
            {
                TimeZoneInfo timeZoneInfo = TimeZoneInfo.FindSystemTimeZoneById(timeZoneId);
                // Convert last run to user's local time zone if it actually came from DB
                if (!string.IsNullOrEmpty(lastRunFromDb))
                    lastRun = TimeZoneInfo.ConvertTime(lastRun, timeZoneInfo);

                nextRun = chron.GetTimeAfter(lastRun);
            }

            // A stale LastRun puts the next occurrence in the past, where it can never fire again.
            var anchor = lastRun;
            if (scheduleStart.HasValue && anchor < scheduleStart.Value) anchor = scheduleStart.Value;
            var floor = TimeZoneInfo.ConvertTime(new DateTimeOffset(lookBackFromUtc < utcNow.AddMinutes(-10) ? DateTime.SpecifyKind(lookBackFromUtc.Value, DateTimeKind.Utc) : utcNow.AddMinutes(-10)), targetTimeZone);
            if (anchor < floor) anchor = floor;
            if (anchor != lastRun) nextRun = chron.GetTimeAfter(anchor);

            var _nextRun = (nextRun.HasValue ? nextRun.Value.ToLocalTime().DateTime : (DateTime?)null);

            DateTime currentTimeInTargetTz = TimeZoneInfo.ConvertTime(utcNow, targetTimeZone);

            bool shouldRun = false;
            if ((scheduleStart.HasValue && _nextRun.HasValue && _nextRun < scheduleStart.Value) ||
                (scheduleEnd.HasValue && _nextRun.HasValue && _nextRun > scheduleEnd.Value))
            {
                shouldRun = false;
            }
            else if (_nextRun.HasValue && currentTimeInTargetTz >= _nextRun
                && (!String.IsNullOrEmpty(lastRunFromDb) || lastRun <= _nextRun))
            {
                shouldRun = true;
            }

            return (_nextRun, shouldRun, currentTimeInTargetTz);
        }

        async Task IJob.Execute(IJobExecutionContext context)
        {
            var passStartUtc = DateTime.UtcNow;
            var apiUrl = _configuration.GetValue<string>("dotNetReport:apiUrl");
            var accountApiKey = _configuration.GetValue<string>("dotNetReport:accountApiToken");
            var databaseApiKey = _configuration.GetValue<string>("dotNetReport:dataconnectApiToken");

            // SMTP or SendGrid, from the Email tab on the setup page (or appsettings.json when not set there)
            var emailSettings = DotNetReportEmail.GetSettings(_configuration);

            var clientId = ""; // you can specify client id here if needed

            // Get all reports with schedule and run the ones that are due
            using (var client = new HttpClient())
            {
                DotNetReportHelper.defaultDateFormat = "United States";
                try
                {
                    var settingsResp = await client.GetAsync($"{apiUrl}/ReportApi/GetAccountSettings?account={accountApiKey}&dataConnect={databaseApiKey}&clientId={clientId}");
                    if (settingsResp.IsSuccessStatusCode)
                    {
                        var settings = JsonConvert.DeserializeObject<Dictionary<string, object>>(await settingsResp.Content.ReadAsStringAsync());
                        var ddf = settings?.GetValueOrDefault("defaultDateFormat")?.ToString();
                        if (!string.IsNullOrWhiteSpace(ddf)) DotNetReportHelper.defaultDateFormat = ddf;
                    }
                }
                catch (Exception ex) { DiagLog("GetAccountSettings", ex); }

                var response = await client.GetAsync($"{apiUrl}/ReportApi/GetScheduledReportsAndDashboards?account={accountApiKey}&dataConnect={databaseApiKey}&clientId={clientId}");

                response.EnsureSuccessStatusCode();

                var content = await response.Content.ReadAsStringAsync();
                var reports = JsonConvert.DeserializeObject<List<ReportWithSchedule>>(content);

                foreach (var report in reports)
                {
                    foreach (var schedule in report.Schedules)
                    {
                        try
                        {
                            schedule.NormalizeFormat();
                            TimeZoneInfo targetTimeZone = !String.IsNullOrEmpty(schedule.TimeZone)
                                ? TimeZoneInfo.FindSystemTimeZoneById(schedule.TimeZone)
                                : TimeZoneInfo.Local;

                            var (nextRun, shouldRun, currentTimeInTargetTz) = CalculateNextRun(
                                 schedule.Schedule,
                                 schedule.TimeZone,
                                 schedule.LastRun ?? DateTime.UtcNow.AddMinutes(-10).ToString(CultureInfo.InvariantCulture),
                                 schedule.ScheduleStart,
                                 schedule.ScheduleEnd,
                                 lookBackFromUtc: _lastPassStartUtc);

                            schedule.NextRun = nextRun;

                            DiagLog($"[{report.Name}] schedule={schedule.Id} shouldRun={shouldRun}"
                                  + $"\n    cron='{schedule.Schedule}' scheduleTz='{schedule.TimeZone}' serverTz='{TimeZoneInfo.Local.Id}'"
                                  + $"\n    utcNow={DateTime.UtcNow:yyyy-MM-dd HH:mm:ss} nowInScheduleTz={currentTimeInTargetTz:yyyy-MM-dd HH:mm:ss} serverLocalNow={DateTime.Now:yyyy-MM-dd HH:mm:ss}"
                                  + $"\n    lastRunFromDb={(string.IsNullOrEmpty(schedule.LastRun) ? "(null)" : schedule.LastRun)}"
                                  + $"\n    computedNextRun(localRunTime to be sent)={nextRun:yyyy-MM-ddTHH:mm:ss}");

                            if (shouldRun)
                            {
                                var isDashboard = report.DashboardId > 0;
                                var itemId = isDashboard ? report.DashboardId : report.ReportId;
                                DotNetReportHelper.CurrentDataFilters = schedule.DataFilters ?? "";

                                DiagLog($"[{report.Name}] dataFilters(schedule)={schedule.DataFilters ?? "(null)"}"
                                      + $"\n    CurrentDataFilters(after set)={DotNetReportHelper.CurrentDataFilters}");

                                // The header is resolved per-report just before the Word export (see
                                // ResolveScheduledReportHeader); PDF/Html get it from the rendered ReportPrint page.
                                string hfFooterHtml = null;
                                bool hfFooterEveryPage = false;
                                try
                                {
                                    var ftrResp = await client.GetAsync($"{apiUrl}/ReportApi/GetReportFooter?account={accountApiKey}&dataConnect={databaseApiKey}&clientId={clientId}&userId={schedule.UserId}");
                                    if (ftrResp.IsSuccessStatusCode)
                                    {
                                        var ftrJson = await ftrResp.Content.ReadAsStringAsync();
                                        var ftr = JsonConvert.DeserializeObject<dynamic>(ftrJson);
                                        if (ftr != null && (bool?)ftr.useReportFooter == true)
                                        {
                                            string rawFooter = (string)ftr.footerJson ?? "";
                                            hfFooterHtml = System.Web.HttpUtility.UrlDecode(rawFooter);
                                            hfFooterEveryPage = (bool?)ftr.includeOnEveryPage == true;
                                        }
                                    }
                                }
                                catch (Exception ex) { DiagLog("GetReportFooter", ex); /* not critical */ }

                                // One run per Email List row when the schedule maps its columns to filters, otherwise one run.
                                List<RecipientRun> runs;
                                try
                                {
                                    runs = await ResolveRecipientRuns(client, apiUrl, accountApiKey, databaseApiKey, clientId, schedule);
                                }
                                catch (Exception rex)
                                {
                                    DiagLog($"[{report.Name}] schedule={schedule.Id} recipient query failed", rex);
                                    await LogScheduleSent(client, apiUrl, accountApiKey, databaseApiKey, schedule, report, isDashboard, isError: true, message: "Recipient query failed: " + rex.Message);
                                    continue;
                                }
                                if (runs.Count == 0)
                                {
                                    DiagLog($"[{report.Name}] schedule={schedule.Id} recipient list is empty, nothing sent");
                                    await LogScheduleSent(client, apiUrl, accountApiKey, databaseApiKey, schedule, report, isDashboard, isError: false, message: "No recipients returned, nothing sent");
                                    continue;
                                }

                                foreach (var run in runs)
                                {
                                DiagLog($"[{report.Name}] schedule={schedule.Id} run recipients={run.Recipients.Count} rowValues={run.RowValues}");
                                response = await client.GetAsync($"{apiUrl}/ReportApi/RunScheduledItem?account={accountApiKey}&dataConnect={databaseApiKey}&scheduleId={schedule.Id}&id={itemId}&localRunTime={schedule.NextRun:yyyy-MM-ddTHH:mm:ss}&isDashboard={isDashboard}&clientId={clientId}&dataFilters={schedule.DataFilters}&rowValues={WebUtility.UrlEncode(run.RowValues)}");
                                response.EnsureSuccessStatusCode();                            

                                content = await response.Content.ReadAsStringAsync();

                                DotNetReportScheduleModel reportToRun = null;
                                List<DotNetReportScheduleModel> reportsToRun = null;
                                var contentToken = JToken.Parse(content);
                                JArray ColumnsOf(DotNetReportScheduleModel r) => (isDashboard ? contentToken[reportsToRun.IndexOf(r)] : contentToken)?["Columns"] as JArray;

                                if (isDashboard)
                                {
                                    reportsToRun = JsonConvert.DeserializeObject<List<DotNetReportScheduleModel>>(content);
                                    foreach (var r in reportsToRun) ApplySavedColumnSettings(r.Columns, ColumnsOf(r));
                                }
                                else
                                {
                                    reportToRun = JsonConvert.DeserializeObject<DotNetReportScheduleModel>(content);
                                    ApplySavedColumnSettings(reportToRun.Columns, ColumnsOf(reportToRun));
                                }

                                DiagLog($"[{report.Name}] RunScheduledItem sent localRunTime={schedule.NextRun:yyyy-MM-ddTHH:mm:ss} dataFilters={schedule.DataFilters ?? "(null)"}"
                                      + $"\n    responseChars={content?.Length ?? 0}"
                                      + $"\n    reportSql={(isDashboard ? string.Join(" || ", (reportsToRun ?? new List<DotNetReportScheduleModel>()).Select(x => x.ReportSql)) : reportToRun?.ReportSql) ?? "(null)"}");

                                var files = new List<byte[]>();
                                byte[] fileData;
                                string fileExt = "";
                                string imageData = "";

                                (string PivotColumn, string PivotFunction) pivotInfo;
                                // Matrix reports are laid out here and rendered like the on-screen matrix export
                                async Task<byte[]> MatrixFile(DotNetReportScheduleModel r)
                                {
                                    var format = MatrixFormat(schedule.Format);
                                    var hdr = format == "pdf" || format == "docx" ? await ResolveScheduledReportHeader(client, apiUrl, accountApiKey, databaseApiKey, clientId, schedule.UserId, r) : (null, false);
                                    return await GetMatrixFile(format, r, ColumnsOf(r), schedule, hdr, r.HideReportFooter ? null : hfFooterHtml, hfFooterEveryPage);
                                }
                                var singleMatrix = !isDashboard && IsMatrix(reportToRun);
                                if (singleMatrix)
                                {
                                    fileExt = "." + MatrixFormat(schedule.Format);
                                    fileData = schedule.Format == "Link" ? null : await MatrixFile(reportToRun);
                                }
                                else
                                switch ((schedule.Format ?? "Excel").ToUpper())
                                {
                                    case "PDF":
                                        if (report.DashboardId > 0)
                                        {
                                            foreach (var r in reportsToRun)
                                            {
                                                if (IsMatrix(r)) { files.Add(await MatrixFile(r)); continue; }
                                                pivotInfo = PreparePivotData(r.Columns);
                                                fileData = UseAltPdf(r) ? await GetPdfFileAlt(r, schedule, pivotInfo) : await DotNetReportHelper.GetPdfFile(JobScheduler.WebAppRootUrl + "/DotnetReport/ReportPrint", r.ReportId, r.ReportSql, r.ConnectKey, r.ReportName, schedule.UserId, clientId, dataFilters: schedule.DataFilters ?? "", expandSqls: r.ReportData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction, canUseAdminMode: true,pageSize:schedule.SelectedPageSize,pageOrientation:schedule.SelectedPageOrientation);
                                                files.Add(fileData);
                                            }

                                            fileData = DotNetReportHelper.GetCombinePdfFile(files);
                                        }
                                        else
                                        {
                                            pivotInfo = PreparePivotData(reportToRun.Columns);
                                            fileData = UseAltPdf(reportToRun) ? await GetPdfFileAlt(reportToRun, schedule, pivotInfo) : await DotNetReportHelper.GetPdfFile(JobScheduler.WebAppRootUrl + "/DotnetReport/ReportPrint", reportToRun.ReportId, reportToRun.ReportSql, reportToRun.ConnectKey, reportToRun.ReportName, schedule.UserId, clientId, dataFilters: schedule.DataFilters ?? "", expandSqls: reportToRun.ReportData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction, canUseAdminMode: true, pageSize: schedule.SelectedPageSize, pageOrientation: schedule.SelectedPageOrientation);
                                        }
                                        fileExt = ".pdf"; 
                                        break;

                                    case "CSV":
                                        pivotInfo = PreparePivotData(reportToRun.Columns);
                                        fileExt = ".csv";
                                        fileData = await DotNetReportHelper.GetCSVFile(reportToRun.ReportSql, reportToRun.ConnectKey, reportToRun.Columns, reportToRun.IncludeSubTotals, expandSqls: reportToRun.ReportData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction);
                                        break;

                                    case "WORD":
                                        if (report.DashboardId > 0)
                                        {
                                            foreach (var r in reportsToRun)
                                            {
                                                if (IsMatrix(r)) { files.Add(await MatrixFile(r)); continue; }
                                                imageData = "";
                                                pivotInfo = PreparePivotData(r.Columns);
                                                if (HasChart(r))
                                                {
                                                    try
                                                    {
                                                        imageData = Convert.ToBase64String(await DotNetReportHelper.GetPdfFile(JobScheduler.WebAppRootUrl + "/DotnetReport/ReportPrint", r.ReportId, r.ReportSql, r.ConnectKey, r.ReportName, schedule.UserId, clientId, dataFilters: schedule.DataFilters ?? "", expandSqls: r.ReportData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction, canUseAdminMode: true, imageOnly: true));
                                                    }
                                                    catch (Exception __ex) { imageData = ""; DiagLog("chart image (imageOnly)", __ex); }
                                                }
                                                string customHtmlR = null;
                                                if (string.Equals(r.ReportType, "Html", StringComparison.OrdinalIgnoreCase))
                                                {
                                                    try
                                                    {
                                                        customHtmlR = await DotNetReportHelper.GetReportRenderedHtml(JobScheduler.WebAppRootUrl + "/DotnetReport/ReportPrint", r.ReportId, r.ReportSql, r.ConnectKey, r.ReportName, schedule.UserId, clientId, dataFilters: schedule.DataFilters ?? "", expandSqls: r.ReportData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction, canUseAdminMode: true);
                                                    }
                                                    catch (Exception ex) { customHtmlR = null; DiagLog("GetReportRenderedHtml(dashboard)", ex); }
                                                }
                                                var rHdr = await ResolveScheduledReportHeader(client, apiUrl, accountApiKey, databaseApiKey, clientId, schedule.UserId, r);
                                                fileData = await DotNetReportHelper.GetWordFile(r.ReportSql, r.ConnectKey, r.ReportName, columns: r.Columns, includeSubtotal: r.IncludeSubTotals, pivot: r.ReportType == "Pivot", chartData: imageData, expandSqls: r.ReportData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction, pageSize: schedule.SelectedPageSize, pageOrientation: schedule.SelectedPageOrientation,
                                                    headerHtml: rHdr.html, footerHtml: r.HideReportFooter ? null : hfFooterHtml, headerEveryPage: rHdr.everyPage, footerEveryPage: hfFooterEveryPage, currentUserName: schedule.UserId, currentUserRoles: null,
                                                    customHtml: customHtmlR, headerStyle: ExcelSettings(r.ReportSettings).header, hideReportName: ExcelSettings(r.ReportSettings).hideName, outerGroupLayout: ExcelSettings(r.ReportSettings).layout, outerGroupPageBreak: ExcelSettings(r.ReportSettings).pageBreak, bandStyles: ExcelSettings(r.ReportSettings).bands, subTotalPerGroup: ExcelSettings(r.ReportSettings).subTotalPerGroup);
                                                files.Add(fileData);
                                            }

                                            fileData = DotNetReportHelper.GetCombineWordFile(files);
                                            fileExt = ".docx";
                                        }
                                        else
                                        {
                                            pivotInfo = PreparePivotData(reportToRun.Columns);
                                            fileExt = ".docx";
                                            if (HasChart(reportToRun))
                                            {
                                                try
                                                {
                                                    imageData = Convert.ToBase64String(await DotNetReportHelper.GetPdfFile(JobScheduler.WebAppRootUrl + "/DotnetReport/ReportPrint", reportToRun.ReportId, reportToRun.ReportSql, reportToRun.ConnectKey, reportToRun.ReportName, schedule.UserId, clientId, dataFilters: schedule.DataFilters ?? "", expandSqls: reportToRun.ReportData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction, canUseAdminMode: true, imageOnly: true));
                                                }
                                                catch (Exception __ex) { imageData = ""; DiagLog("chart image (imageOnly)", __ex); }
                                            }
                                            string customHtml = null;
                                            if (string.Equals(reportToRun.ReportType, "Html", StringComparison.OrdinalIgnoreCase))
                                            {
                                                try
                                                {
                                                    customHtml = await DotNetReportHelper.GetReportRenderedHtml(JobScheduler.WebAppRootUrl + "/DotnetReport/ReportPrint", reportToRun.ReportId, reportToRun.ReportSql, reportToRun.ConnectKey, reportToRun.ReportName, schedule.UserId, clientId, dataFilters: schedule.DataFilters ?? "", expandSqls: reportToRun.ReportData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction, canUseAdminMode: true);
                                                }
                                                catch (Exception ex) { customHtml = null; DiagLog("GetReportRenderedHtml", ex); }
                                            }
                                            var singleHdr = await ResolveScheduledReportHeader(client, apiUrl, accountApiKey, databaseApiKey, clientId, schedule.UserId, reportToRun);
                                            fileData = await DotNetReportHelper.GetWordFile(reportToRun.ReportSql, reportToRun.ConnectKey, reportToRun.ReportName, columns: reportToRun.Columns, includeSubtotal: reportToRun.IncludeSubTotals, pivot: reportToRun.ReportType == "Pivot", chartData: imageData, expandSqls: reportToRun.ReportData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction, pageSize: schedule.SelectedPageSize, pageOrientation: schedule.SelectedPageOrientation,
                                                headerHtml: singleHdr.html, footerHtml: reportToRun.HideReportFooter ? null : hfFooterHtml, headerEveryPage: singleHdr.everyPage, footerEveryPage: hfFooterEveryPage, currentUserName: schedule.UserId, currentUserRoles: null,
                                                customHtml: customHtml, headerStyle: ExcelSettings(reportToRun.ReportSettings).header, hideReportName: ExcelSettings(reportToRun.ReportSettings).hideName, outerGroupLayout: ExcelSettings(reportToRun.ReportSettings).layout, outerGroupPageBreak: ExcelSettings(reportToRun.ReportSettings).pageBreak, bandStyles: ExcelSettings(reportToRun.ReportSettings).bands, subTotalPerGroup: ExcelSettings(reportToRun.ReportSettings).subTotalPerGroup);
                                        }
                                        break;

                                    case "EXCEL-SUB":
                                        pivotInfo = PreparePivotData(reportToRun.Columns);
                                        fileData = await DotNetReportHelper.GetExcelFile(reportToRun.ReportSql, reportToRun.ConnectKey, reportToRun.ReportName, columns: reportToRun.Columns, allExpanded: true, expandSqls: reportToRun.ReportData, includeSubtotal: reportToRun.IncludeSubTotals, pivot: reportToRun.ReportType == "Pivot", pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction,
                                                subTotalPerGroup: ExcelSettings(reportToRun.ReportSettings).subTotalPerGroup, totalRowFormat: ExcelSettings(reportToRun.ReportSettings).totalRowFormat,
                                                outerGroupLayout: ExcelSettings(reportToRun.ReportSettings).layout, outerGroupPageBreak: ExcelSettings(reportToRun.ReportSettings).pageBreak,
                                                bandStyles: ExcelSettings(reportToRun.ReportSettings).bands, headerStyle: ExcelSettings(reportToRun.ReportSettings).header, hideReportName: ExcelSettings(reportToRun.ReportSettings).hideName);
                                        fileExt = ".xlsx";
                                        break;
                                    
                                    case "EXCEL":
                                    default:
                                        if (report.DashboardId > 0)
                                        {
                                            foreach (var r in reportsToRun)
                                            {
                                                if (IsMatrix(r)) { files.Add(await MatrixFile(r)); continue; }
                                                imageData = "";
                                                pivotInfo = PreparePivotData(r.Columns);
                                                if (HasChart(r))
                                                {
                                                    try
                                                    {
                                                        imageData = Convert.ToBase64String(await DotNetReportHelper.GetPdfFile(JobScheduler.WebAppRootUrl + "/DotnetReport/ReportPrint", r.ReportId, r.ReportSql, r.ConnectKey, r.ReportName, schedule.UserId, clientId, dataFilters: schedule.DataFilters ?? "", expandSqls: r.ReportData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction, canUseAdminMode: true, imageOnly: true));
                                                    }
                                                    catch (Exception __ex) { imageData = ""; DiagLog("chart image (imageOnly)", __ex); }
                                                }
                                                fileData = await DotNetReportHelper.GetExcelFile(r.ReportSql, r.ConnectKey, r.ReportName, columns: r.Columns, expandSqls: r.ReportData, includeSubtotal: r.IncludeSubTotals, pivot: r.ReportType == "Pivot", chartData: imageData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction,
                                                subTotalPerGroup: ExcelSettings(r.ReportSettings).subTotalPerGroup, totalRowFormat: ExcelSettings(r.ReportSettings).totalRowFormat,
                                                outerGroupLayout: ExcelSettings(r.ReportSettings).layout, outerGroupPageBreak: ExcelSettings(r.ReportSettings).pageBreak,
                                                bandStyles: ExcelSettings(r.ReportSettings).bands, headerStyle: ExcelSettings(r.ReportSettings).header, hideReportName: ExcelSettings(r.ReportSettings).hideName);
                                                files.Add(fileData);
                                            }

                                            fileData = DotNetReportHelper.GetCombineExcelFile(files, reportsToRun.Select(r => r.ReportName).ToList());
                                            fileExt = ".xlsx";
                                        }
                                        else
                                        {
                                            pivotInfo = PreparePivotData(reportToRun.Columns);
                                            if (HasChart(reportToRun))
                                            {
                                                try
                                                {
                                                    imageData = Convert.ToBase64String(await DotNetReportHelper.GetPdfFile(JobScheduler.WebAppRootUrl + "/DotnetReport/ReportPrint", reportToRun.ReportId, reportToRun.ReportSql, reportToRun.ConnectKey, reportToRun.ReportName, schedule.UserId, clientId, dataFilters: schedule.DataFilters ?? "", expandSqls: reportToRun.ReportData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction, canUseAdminMode: true, imageOnly: true));
                                                }
                                                catch (Exception __ex) { imageData = ""; DiagLog("chart image (imageOnly)", __ex); }
                                            }
                                            fileData = await DotNetReportHelper.GetExcelFile(reportToRun.ReportSql, reportToRun.ConnectKey, reportToRun.ReportName, columns: reportToRun.Columns, expandSqls: reportToRun.ReportData, includeSubtotal: reportToRun.IncludeSubTotals, pivot: reportToRun.ReportType == "Pivot", chartData: imageData, pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction,
                                                subTotalPerGroup: ExcelSettings(reportToRun.ReportSettings).subTotalPerGroup, totalRowFormat: ExcelSettings(reportToRun.ReportSettings).totalRowFormat,
                                                outerGroupLayout: ExcelSettings(reportToRun.ReportSettings).layout, outerGroupPageBreak: ExcelSettings(reportToRun.ReportSettings).pageBreak,
                                                bandStyles: ExcelSettings(reportToRun.ReportSettings).bands, headerStyle: ExcelSettings(reportToRun.ReportSettings).header, hideReportName: ExcelSettings(reportToRun.ReportSettings).hideName);
                                            fileExt = ".xlsx";
                                        }
                                        break;
                                }

                                DiagLog($"[{report.Name}] format={schedule.Format} builtFileBytes={(fileData?.Length ?? 0)}"
                                      + $"\n    CurrentDataFilters(before email)={DotNetReportHelper.CurrentDataFilters}");

                                var recipients = run.Recipients;

                                // One email per recipient so a single bad address cannot stop the rest, and every
                                // delivery is logged individually.
                                foreach (var recipient in recipients)
                                {
                                    try
                                    {
                                        var mail = new MailMessage
                                        {
                                            From = new MailAddress(emailSettings.emailAddress, emailSettings.emailName ?? ""),
                                            Subject = report.Name,
                                            Body = $"Your scheduled report is attached.<br><br>{report.Description}",
                                            IsBodyHtml = true
                                        };
                                        mail.To.Add(recipient);

                                        if (schedule.Format == "Link")
                                        {
                                            mail.Body = $"Please click on the link below to Run your Report:<br><br><a href=\"{JobScheduler.WebAppRootUrl}/DotnetReport/Report?linkedreport=true&noparent=true&reportId={reportToRun.ReportId}\">{(string.IsNullOrWhiteSpace(report.Description) ? report.Name : report.Description)}</a>";
                                        }
                                        else if (fileData != null)
                                        {
                                            var attachment = new Attachment(new MemoryStream(fileData), report.Name + fileExt);
                                            mail.Attachments.Add(attachment);
                                        }

                                        await DotNetReportEmail.SendAsync(_configuration, mail, emailSettings);

                                        await LogScheduleSent(client, apiUrl, accountApiKey, databaseApiKey, schedule, report, isDashboard, isError: false, message: "Sent", recipient: recipient);
                                    }
                                    catch (Exception sendEx)
                                    {
                                        DiagLog($"[{report.Name}] schedule={schedule.Id} send failed for {recipient}", sendEx);
                                        await LogScheduleSent(client, apiUrl, accountApiKey, databaseApiKey, schedule, report, isDashboard, isError: true, message: sendEx.Message, recipient: recipient);
                                    }
                                }
                                } // foreach run
                            }
                        }
                        catch (Exception ex)
                        {
                            DiagLog($"[{report.Name}] schedule={schedule.Id} RUN FAILED", ex);
                            await LogScheduleSent(client, apiUrl, accountApiKey, databaseApiKey, schedule, report, report.DashboardId > 0, isError: true, message: ex.Message);
                            // could not run, ignore error
                        }
                    }
                }
            }
            _lastPassStartUtc = passStartUtc;
        }

        private static bool IsMatrix(DotNetReportScheduleModel r) => string.Equals(r?.ReportType, "Matrix", StringComparison.OrdinalIgnoreCase);

        // Same cutoff as the browser export, larger reports skip Chromium
        private const int AltPdfRowLimit = 1000;

        private static bool UseAltPdf(DotNetReportScheduleModel r)
        {
            if (!new[] { "List", "Summary", "Pivot" }.Contains(r.ReportType)) return false;
            try
            {
                if (!string.IsNullOrEmpty(r.ReportSettings) && (JObject.Parse(r.ReportSettings)["subReports"] as JArray)?.Count > 0) return false;
            }
            catch { /* unreadable settings, we can ignore */ }
            return DotNetReportHelper.GetReportRowCount(r.ReportSql, r.ConnectKey) > AltPdfRowLimit;
        }

        private static async Task<byte[]> GetPdfFileAlt(DotNetReportScheduleModel r, ReportSchedule schedule, (string PivotColumn, string PivotFunction) pivotInfo)
        {
            return await DotNetReportHelper.GetPdfFileAlt(r.ReportSql, r.ConnectKey, r.ReportName, columns: r.Columns, expandSqls: r.ReportData, includeSubtotal: r.IncludeSubTotals,
                pivot: r.ReportType == "Pivot", pivotColumn: pivotInfo.PivotColumn, pivotFunction: pivotInfo.PivotFunction, pageSize: schedule.SelectedPageSize, pageOrientation: schedule.SelectedPageOrientation,
                subTotalPerGroup: ExcelSettings(r.ReportSettings).subTotalPerGroup, reportType: r.ReportType);
        }

        private static string MatrixFormat(string scheduleFormat)
        {
            switch ((scheduleFormat ?? "").ToUpperInvariant())
            {
                case "PDF": return "pdf";
                case "WORD": return "docx";
                case "CSV": return "csv";
                default: return "xlsx";
            }
        }

        private static async Task<byte[]> GetMatrixFile(string format, DotNetReportScheduleModel r, JArray columns, ReportSchedule schedule, (string html, bool everyPage) header, string footerHtml, bool footerEveryPage)
        {
            var settings = ExcelSettings(r.ReportSettings);
            var model = await MatrixScheduledView.BuildAsync(r.ReportSql, r.ConnectKey, r.MatrixLevels, columns, r.ReportSettings, settings.header);
            var name = string.IsNullOrWhiteSpace(r.ReportName) ? "Matrix" : r.ReportName;
            var headerHtml = DotNetReportHelper.SanitizeReportHtml(header.html);
            footerHtml = DotNetReportHelper.SanitizeReportHtml(footerHtml);
            switch (format)
            {
                case "pdf":
                    var html = MatrixExporter.ToPdfHtml(model, name, r.ReportDescription, null, settings.hideName,
                        DotNetReportHelper.SubstituteHtmlPlaceholders(headerHtml, schedule.UserId, null, 1, 1, reportName: name),
                        DotNetReportHelper.SubstituteHtmlPlaceholders(footerHtml, schedule.UserId, null, 1, 1, reportName: name));
                    return await DotNetReportHelper.GetPdfFromHtml(html, schedule.SelectedPageSize, schedule.SelectedPageOrientation);
                case "docx":
                    var (orientation, wordHtml) = MatrixExporter.ToWordHtml(model, schedule.SelectedPageSize, schedule.SelectedPageOrientation);
                    return await DotNetReportHelper.GetWordFile(null, null, name, pageSize: schedule.SelectedPageSize, pageOrientation: orientation,
                        headerHtml: headerHtml, footerHtml: footerHtml, headerEveryPage: header.everyPage, footerEveryPage: footerEveryPage,
                        currentUserName: schedule.UserId, customHtml: wordHtml, hideReportName: settings.hideName);
                case "csv":
                    return MatrixExporter.ToCsv(model);
                default:
                    return MatrixExporter.ToExcel(model, name, r.ReportDescription, null, settings.hideName);
            }
        }

        private static async Task<List<RecipientRun>> ResolveRecipientRuns(HttpClient client, string apiUrl, string accountApiKey, string databaseApiKey, string clientId, ReportSchedule schedule)
        {
            var runs = new List<RecipientRun>();
            if (schedule.EmailQueryId.GetValueOrDefault() <= 0)
            {
                var toList = new RecipientRun();
                toList.Recipients = (schedule.EmailTo ?? "")
                    .Split(new[] { ',', ';' }, StringSplitOptions.RemoveEmptyEntries)
                    .Select(x => x.Trim())
                    .Where(x => !string.IsNullOrEmpty(x))
                    .ToList();
                if (toList.Recipients.Count > 0) runs.Add(toList);
                return runs;
            }

            var resp = await client.GetAsync($"{apiUrl}/ReportApi/GetDataDrivenQuerySql?account={accountApiKey}&dataConnect={databaseApiKey}&id={schedule.EmailQueryId.Value}&clientId={clientId}&userId={schedule.UserId}&dataFilters={WebUtility.UrlEncode(schedule.DataFilters ?? "")}");
            resp.EnsureSuccessStatusCode();
            var json = await resp.Content.ReadAsStringAsync();
            var result = JsonConvert.DeserializeObject<dynamic>(json);
            string encryptedSql = result?.sql;
            string connectKey = result?.connectKey;
            if (string.IsNullOrEmpty(encryptedSql)) throw new Exception("Recipient query returned no SQL");

            var rows = await DotNetReportHelper.GetDataDrivenQueryRows(encryptedSql, connectKey);

            // No column mapped to a filter: one run to everyone, as before.
            if (!Regex.IsMatch(schedule.Filters ?? "", "\"EmailListColumn\":\"[^\"]"))
            {
                var everyone = new RecipientRun();
                everyone.Recipients = DotNetReportHelper.ExtractEmailRecipients(rows);
                if (everyone.Recipients.Count > 0) runs.Add(everyone);
                return runs;
            }

            // Mapped: one run per row, that row's values feeding the mapped filters.
            var emailColumn = 0;
            for (var i = 0; i < rows.Columns.Count; i++)
                if (string.Equals(rows.Columns[i].ColumnName, "Email", StringComparison.OrdinalIgnoreCase)) emailColumn = i;

            foreach (System.Data.DataRow row in rows.Rows)
            {
                var email = (row[emailColumn] == null ? "" : row[emailColumn].ToString()).Trim();
                if (email.Length == 0 || email.IndexOf('@') < 0) continue;

                var values = new Dictionary<string, string>();
                for (var i = 0; i < rows.Columns.Count; i++)
                    values[rows.Columns[i].ColumnName] = row[i] == null ? "" : row[i].ToString();

                var one = new RecipientRun();
                one.Recipients.Add(email);
                one.RowValues = JsonConvert.SerializeObject(values);
                runs.Add(one);
            }
            return runs;
        }

        private static async Task LogScheduleSent(HttpClient client, string apiUrl, string accountApiKey, string databaseApiKey, ReportSchedule schedule, ReportWithSchedule report, bool isDashboard, bool isError, string message, string recipient = null)
        {
            try
            {
                var itemId = isDashboard ? report.DashboardId : report.ReportId;
                var itemName = System.Web.HttpUtility.UrlEncode(report.Name ?? "");
                var format = System.Web.HttpUtility.UrlEncode(schedule.Format ?? "");
                var sentTo = System.Web.HttpUtility.UrlEncode(recipient ?? schedule.EmailTo ?? "");
                var msg = System.Web.HttpUtility.UrlEncode(message ?? "");
                await client.GetAsync($"{apiUrl}/ReportApi/LogScheduleSent?account={accountApiKey}&dataConnect={databaseApiKey}&scheduleId={schedule.Id}&itemId={itemId}&isDashboard={isDashboard}&itemName={itemName}&format={format}&sentTo={sentTo}&isError={isError}&message={msg}");
            }
            catch { /* logging failure should not break the job */ }
        }

        private static void ApplySavedColumnSettings(List<ReportHeaderColumn> columns, JArray saved)
        {
            if (columns == null || saved == null) return;
            string Text(JToken t) => t == null || t.Type == JTokenType.Null || string.IsNullOrWhiteSpace(t.ToString()) ? null : t.ToString();

            for (var i = 0; i < columns.Count && i < saved.Count; i++)
            {
                var column = columns[i];
                if (column == null || !(saved[i] is JObject source)) continue;

                column.fieldFormating = column.fieldFormating ?? Text(source["fieldFormat"]);
                column.decimalPlacesDigit = column.decimalPlacesDigit ?? (int.TryParse(Text(source["decimalPlaces"]), out var digits) ? digits : (int?)null);

                JObject settings = null;
                try { settings = source["fieldSettings"] as JObject ?? JObject.Parse(Text(source["fieldSettings"]) ?? "{}"); }
                catch (JsonException ex) { DiagLog("fieldSettings", ex); }
                if (settings == null) continue;

                column.currencySymbol = column.currencySymbol ?? Text(settings["currencyFormat"]);
                column.headerAlign = column.headerAlign ?? Text(settings["headerAlign"]);
                column.dateFormat = column.dateFormat ?? Text(settings["dateFormat"]);
                column.customDateFormat = column.customDateFormat ?? Text(settings["customDateFormat"]);
                column.fieldLabel2 = column.fieldLabel2 ?? Text(settings["fieldLabel2"]);
                column.totalRowAggregate = column.totalRowAggregate ?? Text(settings["totalRowAggregate"]);
                column.outerGroup = column.outerGroup || string.Equals(Text(settings["outerGroup"]), "true", StringComparison.OrdinalIgnoreCase);
                if (string.Equals(Text(settings["outerGroupShowLabel"]), "false", StringComparison.OrdinalIgnoreCase)) column.outerGroupShowLabel = false;
            }
        }

        public (string PivotColumn, string PivotFunction) PreparePivotData(List<ReportHeaderColumn> columns)
        {
            var pivotColumn = columns.FirstOrDefault(x => x.aggregateFunction == "Pivot");
            string pivotFunction = string.Empty;

            if (pivotColumn != null)
            {
                int pivotColumnIndex = columns.FindIndex(x => x.aggregateFunction == "Pivot");

                if (pivotColumnIndex >= 0 && pivotColumnIndex < columns.Count - 1)
                {
                    var nextValue = columns[pivotColumnIndex + 1];
                    pivotFunction = nextValue.aggregateFunction;
                }
            }

            return (
                 pivotColumn?.fieldName ?? string.Empty,
                 pivotColumn != null && !string.IsNullOrEmpty(pivotFunction) ? pivotFunction : string.Empty
             );
        }

        // Resolves the header html a scheduled report should use, honoring its per-report selection:
        // "don't use" (HideReportHeader / ReportHeaderId == -1) -> none; a custom per-report header ->
        // used verbatim; otherwise the chosen named header id is resolved server-side (chosen ->
        // client default -> global default) via GetReportHeader.
        private static (string layout, bool pageBreak, List<NestedBandStyle> bands, NestedBandStyle header, bool hideName, bool subTotalPerGroup, string totalRowFormat) ExcelSettings(string reportSettings)
        {
            try
            {
                if (string.IsNullOrEmpty(reportSettings)) return (null, false, null, null, false, false, "row");
                var rs = Newtonsoft.Json.Linq.JObject.Parse(reportSettings);
                string Str(Newtonsoft.Json.Linq.JToken t, string key) => t?[key]?.Type == Newtonsoft.Json.Linq.JTokenType.Null ? null : t?[key]?.ToString();
                var ts = rs["tableSettings"];
                NestedBandStyle header = null;
                if (ts != null && ts.Type == Newtonsoft.Json.Linq.JTokenType.Object)
                {
                    header = new NestedBandStyle
                    {
                        backColor = Str(ts, "headerBackColor"),
                        fontColor = Str(ts, "headerFontColor"),
                        align = Str(ts, "headerAlign"),
                        border = Str(ts, "headerBorder") ?? "none",
                        borderColor = Str(ts, "headerBorderColor"),
                        bold = ts["headerBold"]?.Type == Newtonsoft.Json.Linq.JTokenType.Boolean && ts["headerBold"].ToObject<bool>(),
                        rowAlign = Str(ts, "rowAlign"),
                        rowBorder = Str(ts, "rowBorder"),
                        rowBorderColor = Str(ts, "rowBorderColor"),
                        altRowBackColor = Str(ts, "altRowBackColor"),
                        altRowFontColor = Str(ts, "altRowFontColor"),
                        rowBackColor = Str(ts, "rowBackColor"),
                        rowFontColor = Str(ts, "rowFontColor")
                    };
                }
                List<NestedBandStyle> bands = null;
                if (rs["outerGroupBandStyles"] is Newtonsoft.Json.Linq.JArray bandArray && bandArray.Count > 0)
                    bands = bandArray.ToObject<List<NestedBandStyle>>();
                return (
                    Str(rs, "outerGroupLayout"),
                    rs["outerGroupPageBreak"]?.Type == Newtonsoft.Json.Linq.JTokenType.Boolean && rs["outerGroupPageBreak"].ToObject<bool>(),
                    bands,
                    header,
                    rs["HideReportName"]?.Type == Newtonsoft.Json.Linq.JTokenType.Boolean && rs["HideReportName"].ToObject<bool>(),
                    rs["subTotalPerGroup"]?.Type == Newtonsoft.Json.Linq.JTokenType.Boolean && rs["subTotalPerGroup"].ToObject<bool>(),
                    Str(rs, "totalRowFormat") ?? "row");
            }
            catch
            {
                return (null, false, null, null, false, false, "row");
            }
        }

        private async Task<(string html, bool everyPage)> ResolveScheduledReportHeader(HttpClient client, string apiUrl, string accountApiKey, string databaseApiKey, string clientId, string userId, DotNetReportScheduleModel r)
        {
            try
            {
                if (r == null || r.HideReportHeader) return (null, false);

                int reportHeaderId = 0;
                bool useCustom = false;
                string customHtml = null;
                if (!string.IsNullOrEmpty(r.ReportSettings))
                {
                    try
                    {
                        var rs = JsonConvert.DeserializeObject<Dictionary<string, object>>(r.ReportSettings);
                        if (rs != null)
                        {
                            if (rs.TryGetValue("ReportHeaderId", out var rid) && rid != null) int.TryParse(rid.ToString(), out reportHeaderId);
                            if (rs.TryGetValue("UseCustomReportHeader", out var uc) && uc != null) bool.TryParse(uc.ToString(), out useCustom);
                            if (rs.TryGetValue("CustomReportHeaderHtml", out var ch) && ch != null) customHtml = ch.ToString();
                        }
                    }
                    catch { /* malformed ReportSettings -> fall back to default header */ }
                }

                if (reportHeaderId == -1) return (null, false); // don't use a header
                if (useCustom) return (System.Web.HttpUtility.UrlDecode(customHtml ?? ""), false);

                var resp = await client.GetAsync($"{apiUrl}/ReportApi/GetReportHeader?account={accountApiKey}&dataConnect={databaseApiKey}&clientId={clientId}&userId={userId}&reportHeaderId={reportHeaderId}");
                if (resp.IsSuccessStatusCode)
                {
                    var j = await resp.Content.ReadAsStringAsync();
                    var h = JsonConvert.DeserializeObject<dynamic>(j);
                    if (h != null && (bool?)h.useReportHeader == true)
                        return (System.Web.HttpUtility.UrlDecode((string)h.headerJson ?? ""), (bool?)h.includeOnEveryPage == true);
                }
            }
            catch (Exception ex) { DiagLog("ResolveScheduledReportHeader", ex); }
            return (null, false);
        }
    }
}