<%@ Page Title="Report Setup" Language="C#" MasterPageFile="~/DotNetReport/ReportLayout.Master" AutoEventWireup="true" CodeBehind="Setup.aspx.cs" Inherits="ReportBuilder.WebForms.DotNetReport.Setup" Async="true" %>

<asp:Content ID="Content2" ContentPlaceHolderID="head" runat="server">
  <link href="../Content/bootstrap-editable.css" rel="stylesheet" />
  <link href="../Content/tribute.css" rel="stylesheet" />
<style type="text/css">
    .glyphicon-ok:before {
        content: "\f00c";
    }

    .glyphicon-remove:before {
        content: "\f00d";
    }

    .glyphicon {
        display: inline-block;
        font: normal normal normal 14px/1 FontAwesome;
        font-size: inherit;
        text-rendering: auto;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
    }

    .table-name-label {
        display: inline-block;
        max-width: 200px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        vertical-align: middle;
    }
</style>
</asp:Content>
<asp:Content ID="Content1" ContentPlaceHolderID="scripts" runat="server">    
    <script>$.fn.popover = { Constructor: {} };</script>
    <script src="../Scripts/tribute.min.js"></script>
    <script src="../Scripts/dotnetreport-setup.js"></script>
    <script src="../Scripts/knockout.mapping-latest.js"></script>
    <script src="../Scripts/bootstrap-editable.min.js"></script>
    <script src="../Scripts/knockout.x-editable.min.js"></script>
    <script type="text/javascript">

        $.fn.editable.defaults.mode = 'inline';

        function closeall() {
            $('.panel-collapse.in')
                .collapse('hide');
        };

        function openall() {
            $('.panel-collapse.in')
                .collapse('show');
        };

        $(document).ready(function () {
            var queryParams = Object.fromEntries((new URLSearchParams(window.location.search)).entries());
            ajaxcall({
                type: 'POST',
                url: '/DotNetReport/ReportService.asmx/LoadSetupSchema',
                data: JSON.stringify({
                    databaseApiKey: (queryParams.databaseApiKey || ''),
                    onlyApi: (queryParams.onlyApi === 'false' ? false : true)
                })
            }).done(function (model) {
                if (model.d) model = model.d;
                if (model.Result) model = model.Result;
                showUsersAccessLink({ allowAdminMode: true }); // the setup schema only loads in Admin Mode
                var options = {
                    model: model,
                    saveTableUrl: '/ReportApi/SaveTable',
                    deleteTableUrl: '/ReportApi/DeleteTable',
                    getRelationsUrl: '/ReportApi/GetRelations',
                    getDataConnectionsUrl: '/ReportApi/GetDataConnections',
                    updateDataConnectionUrl: '/ReportApi/UpdateDataConnection',
                    saveRelationsUrl: '/ReportApi/SaveRelations',
                    addDataConnectionUrl: '/ReportApi/AddDataConnection',
                    saveProcUrl: '/ReportApi/SaveProcedure',
                    deleteProcUrl: '/ReportApi/DeleteProcedure',
                    saveCustomFuncUrl: '/ReportApi/SaveCustomFunction',
                    deleteCustomFuncUrl: '/ReportApi/DeleteCustomFunction',
                    getSchedulesUrl: '/ReportApi/GetScheduledReportsAndDashboards',
                    getTimeZonesUrl: '/DotNetReport/ReportService.asmx/GetAllTimezones',
                    deleteScheduleUrl: '/ReportApi/DeleteSchedule',
                    saveCategoriesUrl: '/ReportApi/SaveCategories',
                    getCategoriesUrl: '/ReportApi/GetCategories',
                    updateDbConnectionUrl: '/DotNetReport/ReportService.asmx/UpdateDbConnection',
                    sendTestEmailUrl: '/DotNetReport/ReportService.asmx/SendTestEmail',
                    getEmailSettingsUrl: '/DotNetReport/ReportService.asmx/GetEmailSettings',
                    saveEmailSettingsUrl: '/DotNetReport/ReportService.asmx/SaveEmailSettings',
                    switchWorkspaceUrl: '/DotNetReport/ReportService.asmx/SwitchWorkspace',
                    getEmailQueriesUrl: '/ReportApi/GetDataDrivenQueries',
                    saveEmailQueryUrl: '/ReportApi/SaveDataDrivenQuery',
                    deleteEmailQueryUrl: '/ReportApi/DeleteDataDrivenQuery',
                    previewEmailListUrl: '/DotNetReport/ReportService.asmx/PreviewEmailList',
                    getAppSettingUrl: '/ReportApi/GetAccountSettings',
                    saveAppSettingUrl: '/ReportApi/ChangeAccountSettings',
                    reportsApiUrl: '/DotNetReport/ReportService.asmx/CallReportApi',
                    runReportApiUrl: '/DotNetReport/ReportService.asmx/RunReportApi',
                    reportWizard: $("#modal-reportbuilder"),
                    lookupListUrl: '/DotNetReport/ReportService.asmx/GetLookupList',
                    getUsersAndRoles: '/DotNetReport/ReportService.asmx/GetUsersAndRoles',
                    sendPasswordSetupUrl: '/DotNetReport/ReportService.asmx/SendUserPasswordSetup',
                    searchProcUrl: '/DotNetReport/ReportService.asmx/SearchProcedure',
                    getDatabaseRelationsUrl: '/DotNetReport/ReportService.asmx/GetDatabaseRelations',
                    getSchemaFromSql: '/DotNetReport/ReportService.asmx/GetSchemaFromSql',
                    apiUrl: '/DotNetReport/ReportService.asmx/CallReportApi',
                    getPreviewFromSqlUrl: '/DotNetReport/ReportService.asmx/GetPreviewFromSql',
                    onlyApi: queryParams.onlyApi !== 'false',
                    loadSchemaUrl: '/DotNetReport/ReportService.asmx/LoadSetupSchema',
                    buildDynamicFunctionsUrl: '/DotNetReport/ReportService.asmx/BuildDynamicFunctions',
                    currentUserId: model.CurrentUserId
                };

                var vm = new manageViewModel(options);
                vm.LoadJoins();
                vm.setupManageAccess();
                vm.LoadSchedules();
                vm.LoadCategories();
                ko.applyBindings(vm);
                vm.LoadDataConnections();

                vm.customSql.textQuery.setupQuery();
            }).fail(function (x) {
                var r = x.responseJSON || {};
                $('#setup-loading').removeClass().addClass('alert alert-danger')
                    .text(r.message || r.Message || 'Setup could not be loaded. Please check that the Dotnet Report API service is running.');
            });
        });

    </script>

</asp:Content>
<asp:Content ID="Content4" ContentPlaceHolderID="body" runat="server">

<div>
    <h2>Manage Dotnet Report</h2>
    <p>
        Choose the tables, columns and joins people can report on, and set up your workspace, email and app settings.
    </p>
    <div class="alert alert-danger d-flex justify-content-between align-items-center">
        <div>
            Do not expose this Setup Tool to end users who should not have access to it. Ideally, only Developers should be given access to this utility.
        </div>
        <button class="btn btn-primary ms-3" data-bind="click: refreshAll" title="Reload all Table and Columns">
            <i class="fa fa-refresh"></i> Refresh
        </button>
    </div>

    <div id="setup-loading" data-bind="visible: false;">
        Loading...
    </div>

    <div class="d-flex justify-content-between align-items-center">
        <!-- Nav tabs -->
        <ul class="nav nav-tabs flex-grow-1" role="tablist">
            <li role="presentation" class="nav-item">
                <a class="nav-link active" href="#tablesfields" aria-controls="home" role="tab" data-bs-toggle="tab" data-bind="click: function() { customTableMode(false); activeTable(null);}">
                    <i class="fa fa-database"></i> Database Tables
                </a>
            </li>
            <li role="presentation" class="nav-item">
                <a class="nav-link" href="#tablesfields" aria-controls="custom" role="tab" data-bs-toggle="tab" data-bind="click: function() { customTableMode(true); activeTable(null); }">
                    <i class="fa fa-table"></i> Custom Tables
                </a>
            </li>
            <li role="presentation" class="nav-item">
                <a class="nav-link" href="#relations" aria-controls="profile" role="tab" data-bs-toggle="tab">
                    <i class="fa fa-link"></i> Relations
                </a>
            </li>
            <li role="presentation" class="nav-item">
                <a class="nav-link" href="#procedure" aria-controls="procedure" role="tab" data-bs-toggle="tab">
                    <i class="fa fa-code"></i> Stored Procs
                </a>
            </li>
            <li role="presentation" class="nav-item">
                <a class="nav-link" href="#schedules" aria-controls="schedules" role="tab" data-bs-toggle="tab">
                    <i class="fa fa-clock-o"></i> Schedules
                </a>
            </li>
            <li role="presentation" class="nav-item">
                <a class="nav-link" href="#emailqueries" aria-controls="emailqueries" role="tab" data-bs-toggle="tab" data-bind="click: function() { emailQueries.load(); }">
                    <i class="fa fa-envelope-o"></i> Email Lists
                </a>
            </li>
            <li role="presentation" class="nav-item" style="display: none;" data-bind="visible: settings.useFunctions">
                <a class="nav-link" href="#functions" aria-controls="functions" role="tab" data-bs-toggle="tab">
                    <i class="fa fa-cogs"></i> Custom Functions
                </a>
            </li>
            <li role="presentation" class="nav-item">
                <a class="nav-link" href="#manageaccess" aria-controls="manageaccess" role="tab" data-bs-toggle="tab">
                    <i class="fa fa-folder"></i> Manage Reports
                </a>
            </li>
            <li role="presentation" class="nav-item">
                <a class="nav-link" href="#connection" aria-controls="home" role="tab" data-bs-toggle="tab">
                    <i class="fa fa-plug"></i> App Settings
                </a>
            </li>
        </ul>

    </div>
    <br />
</div>
<!-- Tab panes -->
<div class="fix-content" style="display: none;" data-bind="visible: true">
    <div class="tab-content">
        <div role="tabpanel" class="tab-pane" id="connection">
            <ul class="nav nav-tabs" id="appSettingsTabs" role="tablist">
                <li class="nav-item" role="presentation">
                    <button class="nav-link active" id="workspace-settings-tab" data-bs-toggle="tab" data-bs-target="#workspaceSettings" type="button" role="tab">Workspace</button>
                </li>
                <li class="nav-item" role="presentation">
                    <button class="nav-link" id="general-settings-tab" data-bs-toggle="tab" data-bs-target="#generalSettings" type="button" role="tab">General</button>
                </li>
                <li class="nav-item" role="presentation">
                    <button class="nav-link" id="email-settings-tab" data-bs-toggle="tab" data-bs-target="#emailSettings" type="button" role="tab">Email</button>
                </li>
                <li class="nav-item" role="presentation">
                    <button class="nav-link" id="subscription-tab" data-bs-toggle="tab" data-bs-target="#subscriptionInfo" type="button" role="tab" data-bind="click: function () { settings.loadSubscription(); return true; }">Subscription</button>
                </li>
            </ul>
            <div class="tab-content mt-3" style="padding-bottom: 80px;">
            <div class="tab-pane fade show active" id="workspaceSettings" role="tabpanel" aria-labelledby="workspace-settings-tab">
            <b>Manage Workspace</b>
            <p>
                A Workspace groups your database connection, its tables, stored procedures and other configuration, with its Reports and Dashboards.
                You can create multiple Workspaces, for example for different databases or environments, and switch between them.
            </p>
            <hr />
            <div class="form-row" data-bind="visible: true">
                <div class="form-group">
                    <div class="control-group">
                        <b>Current Workspace:</b><br />
                        <select class="form-select" style="width:25%" data-bind="options: DataConnections, optionsText: 'DataConnectName', optionsValue: 'DataConnectGuid', value: currentConnectionKey"></select>
                    </div>
                    <div data-bind="visible: importingFile">
                        <br />
                        <div class="alert alert-info">
                            Please select a file you have previously exported from this utility. The system will load the screen with the Data Connection setting in the file, however, it will <b>NOT</b> be saved until you press the Save All button or Save individual tables
                            <br />
                            <div class="input-group">
                                <input type="file" accept=".json" id="import-file" data-bind="event: { change: function() { importFile($element.files[0]) } }" />
                                <span class="input-group-btn">
                                    <button class="btn btn-link" data-bind="click: importCancel">Cancel</button>
                                </span>
                            </div>

                        </div>
                    </div>
                    <br />
                    <div class="col-sm-12 col-md-8 col-lg-7" data-bind="hidden: canSwitchConnection">
                        <div class="card" data-bind="with: DbConfig">
                            <div class="card-body">
                                <div class="row align-items-center">
                                    <div class="col-md-7 small">
                                        <div class="mb-2"><b><i class="fa fa-database me-1 text-primary"></i> Database Connection</b></div>
                                        <!-- ko if: savedType() -->
                                        <table class="table table-sm table-borderless mb-0">
                                            <tr><td class="text-muted ps-0" style="width: 40%;">Database type</td><td data-bind="text: typeText(savedType())"></td></tr>
                                            <tr data-bind="visible: savedServer"><td class="text-muted ps-0">Server</td><td class="text-break"><span data-bind="text: savedServer"></span><span data-bind="visible: savedConnectionType() === 'Build' && savedPort(), text: ', port ' + savedPort()"></span></td></tr>
                                            <tr data-bind="visible: savedDatabase"><td class="text-muted ps-0">Database</td><td class="text-break" data-bind="text: savedDatabase"></td></tr>
                                            <!-- ko if: savedConnectionType() === 'Key' -->
                                            <tr><td class="text-muted ps-0">Connection string</td><td>Key <b data-bind="text: savedConnectionKey"></b> in appsettings.json</td></tr>
                                            <!-- /ko -->
                                            <!-- ko if: savedConnectionType() === 'Build' -->
                                            <tr><td class="text-muted ps-0">Sign-in</td><td data-bind="text: savedAuth() === 'Username' ? 'User ' + savedUsername() : 'Integrated Security'"></td></tr>
                                            <!-- /ko -->
                                            <tr><td class="text-muted ps-0">Tables selected</td><td data-bind="text: $root.Tables.availableTables().length"></td></tr>
                                            <tr><td class="text-muted ps-0">Joins</td><td data-bind="text: $root.Joins().length"></td></tr>
                                        </table>
                                        <!-- /ko -->
                                        <!-- ko ifnot: savedType() -->
                                        <div class="text-muted">
                                            Using <b data-bind="text: $root.currentAppConnectionKey() || 'Default'"></b> connection string in appsettings.json by default.<br />
                                            To use a different database, click Connect to Database.
                                        </div>
                                        <!-- /ko -->
                                        <div class="mt-3 mb-1"><b><i class="fa fa-server me-1 text-primary"></i> Report API Service</b></div>
                                        <div class="text-muted text-break">Backend API Service URL connected to:</div>
                                        <div class="text-muted text-break" data-bind="text: $root.apiServiceUrl"></div>
                                    </div>
                                    <div class="col-md-5 text-center">
                                        <div class="m-2 card p-4" style="background:#dcf5ff;cursor:pointer" data-bind="click: open">
                                            <i class="fa fa-database fa-3x text-primary mb-2"></i>
                                            <p class="mb-0" data-bind="text: savedType() ? 'Change Database Connection' : 'Connect to Database'"></p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div style="margin-top:16px"></div>
                    <button class="btn btn-primary btn-sm" data-bind="click: switchConnection, visible: canSwitchConnection">Switch Workspace</button>
                    <button class="btn btn-primary btn-sm" data-bind="click: editDataConnectionModal, hidden: canSwitchConnection" data-bs-toggle="modal" data-bs-target="#add-connection-modal">Edit Workspace Details</button>
                    <button class="btn btn-primary btn-sm" data-bind="click: newDataConnectionModal" data-bs-toggle="modal" data-bs-target="#add-connection-modal">Add New Workspace</button>
                    <button class="btn btn-primary btn-sm" data-bind="click: exportAll, visible: false">Export Workspace</button>
                    <button class="btn btn-primary btn-sm" data-bind="click: importStart, visible: false">Import Workspace</button>
                </div>
            </div>
            </div>
            <div class="tab-pane fade" id="generalSettings" role="tabpanel" aria-labelledby="general-settings-tab">
            <div class="card">
                <div class="card-header">
                    <b>Account Level Settings</b>
                </div>
                <div class="card-body">
                    <div data-bind="with: settings">
                        <div class="row">
                            <div class="col-md-6">
                                <h6 class="mt-2 mb-2">Admin Options</h6>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" id="useClientIdInAdmin" data-bind="checked: useClientIdInAdmin">
                                    <label class="form-check-label" for="useClientIdInAdmin">Use Client ID in Admin mode</label>
                                    <small class="text-muted d-block">Enable this to respect client IDs even when in admin mode.</small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" id="useSqlBuilderInAdminMode" data-bind="checked: useSqlBuilderInAdminMode">
                                    <label class="form-check-label" for="useSqlBuilderInAdminMode">Use SQL Builder in Admin Mode</label>
                                    <small class="text-muted d-block">Allows SQL query builder access <b>only</b> in admin mode.</small>
                                </div>
                                <h6 class="mt-3 mb-2">Customization</h6>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" id="useSqlCustomField" data-bind="checked: useSqlCustomField">
                                    <label class="form-check-label" for="useSqlCustomField">Use SQL in Custom Field</label>
                                    <small class="text-muted d-block">Allows the use of SQL expressions in custom fields.</small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" data-bind="checked: showDesignerHints">
                                    <label class="form-check-label">Show Designer Tips &amp; Guidance</label>
                                    <small class="text-muted d-block">Display contextual tips and explanations throughout the report designer to help users understand available options.</small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" data-bind="checked: useAltPivot">
                                    <label class="form-check-label">Pivot with Drilldown</label>
                                    <small class="text-muted d-block">Use alternate Pivot method that doesn’t use SQL’s PIVOT.<br>Allows drilldown, but may be slower.</small>
                                </div>
                                <div class="form-check" data-bind="visible: isEnterprise">
                                    <input type="checkbox" class="form-check-input" data-bind="checked: useFunctions">
                                    <label class="form-check-label">Use Functions</label>
                                    <small class="text-muted d-block">
                                        Enable calculated functions for List reports only.<br>
                                        Available for Enterprise license users.
                                    </small>
                                </div>
                                <div class="mb-2 mt-2">
                                    <label class="form-label mb-1" for="defaultDateFormatSelect">Default Date Format</label>
                                    <select class="form-select form-select-sm" id="defaultDateFormatSelect" style="max-width: 220px;"
                                            data-bind="options: dateFormatOptions, value: defaultDateFormat"></select>
                                    <small class="text-muted d-block">Date format used by all date pickers when a field doesn't override it. e.g. <em>New Zealand</em> uses <code>dd/mm/yyyy</code>.</small>
                                </div>
                                <h6 class="mt-3 mb-2">Report Options</h6>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" id="allowUsersToCreateReports" data-bind="checked: allowUsersToCreateReports">
                                    <label class="form-check-label" for="allowUsersToCreateReports">Allow All Users to Create Reports</label>
                                    <small class="text-muted d-block">Permits users to generate and customize reports.</small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" id="allowUsersToCreateDashboards" data-bind="checked: allowUsersToCreateDashboards">
                                    <label class="form-check-label" for="allowUsersToCreateDashboards">Allow All Users to Create Dashboards</label>
                                    <small class="text-muted d-block">Permits users to generate and customize dashboards.</small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" data-bind="checked: showImportExport">
                                    <label class="form-check-label">Allow All Users to export/import reports</label>
                                    <small class="text-muted d-block">
                                        Allow non admin users to export and import Reports in the system.
                                    </small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" data-bind="checked: canCopyReport">
                                    <label class="form-check-label">Always allow users to copy reports</label>
                                    <small class="text-muted d-block">
                                        Allow users with View Only access to copy Reports in the system.
                                    </small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" data-bind="checked: showScheduling">
                                    <label class="form-check-label">Hide Report/Dashboard Scheduling</label>
                                    <small class="text-muted d-block">
                                        Removes scheduling in reports and dashboard, select only if you don't want to use scheduling feature.
                                    </small>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <h6 class="mt-2 mb-2">Folder Options</h6>
                                <div class="form-check" data-bind="visible: false">
                                    <input type="checkbox" class="form-check-input" id="noFolders" data-bind="checked: noFolders">
                                    <label class="form-check-label" for="noFolders">No Folders</label>
                                    <small class="text-muted d-block">Disables the use of folders in the application.</small>
                                </div>
                                <div class="form-check" data-bind="visible: false">
                                    <input type="checkbox" class="form-check-input" id="noDefaultFolder" data-bind="checked: noDefaultFolder">
                                    <label class="form-check-label" for="noDefaultFolder">No Default Folder</label>
                                    <small class="text-muted d-block">Removes the Default folder.</small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" data-bind="checked: showEmptyFolders">
                                    <label class="form-check-label">Show Empty Folders</label>
                                    <small class="text-muted d-block">Will show empty folders for non admin users.</small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" id="allowUsersToManageFolders" data-bind="checked: allowUsersToManageFolders">
                                    <label class="form-check-label" for="allowUsersToManageFolders">Allow All Users to Manage Folders</label>
                                    <small class="text-muted d-block">Grants permission to organize and manage folders without admin mode.</small>
                                </div>
                                <h6 class="mt-3 mb-2">Export Options</h6>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" data-bind="checked: useAltPdf">
                                    <label class="form-check-label">PDF Export without Chromium</label>
                                    <small class="text-muted d-block">Use alternate PDF export method that doesn’t rely on Chromium.</small>
                                </div>
                                <div class="mb-2 mt-1" data-bind="visible: !useAltPdf()">
                                    <label class="form-label mb-1" for="altPdfRowLimit">Large Report PDF Row Limit
                                        <i class="fa fa-info-circle text-muted ms-1" style="cursor: help;" title="Chromium renders the whole report as a web page before printing it, so large reports can time out or run out of memory. Reports with more rows than this use the PDF export without Chromium instead. Default 100, max 1000; higher limits are slower and use more memory."></i>
                                    </label>
                                    <input class="form-control form-control-sm" type="number" min="1" max="1000" id="altPdfRowLimit" data-bind="value: altPdfRowLimit" style="max-width: 120px;">
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" data-bind="checked: dontXmlExport">
                                    <label class="form-check-label">Hide XML Export option</label>
                                    <small class="text-muted d-block">Remove XML Export option.</small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" data-bind="checked: dontWordExport">
                                    <label class="form-check-label">Hide Word Export option</label>
                                    <small class="text-muted d-block">Remove Word Export option.</small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" data-bind="checked: showPageSize">
                                    <label class="form-check-label">Show Page Size on PDF & Word export</label>
                                    <small class="text-muted d-block">Display document dimensions in exported PDF & Word.</small>
                                </div>
                                <div class="form-check">
                                    <input type="checkbox" class="form-check-input" id="applyExportRowLimit" data-bind="checked: applyExportRowLimit">
                                    <label class="form-check-label" for="applyExportRowLimit">Apply Export Row Limit</label>
                                    <small class="text-muted d-block">Ask users to schedule exports over this many rows.</small>
                                </div>
                                <div class="d-flex align-items-center gap-2 mb-2 mt-1 ms-4">
                                    <input class="form-control form-control-sm" type="number" min="1" id="exportRowLimit" title="Row limit" data-bind="value: exportRowLimit, enable: applyExportRowLimit" style="max-width: 120px;">
                                    <select class="form-select form-select-sm" style="max-width: 260px;" data-bind="value: exportRowLimitMode, enable: applyExportRowLimit">
                                        <option value="warn">Warn, allow export anyway</option>
                                        <option value="block">Block, must schedule</option>
                                    </select>
                                </div>

                                <h6 class="mt-3 mb-2">AI Assistant <span class="badge bg-warning text-dark" style="font-size: 10px;">BETA</span></h6>
                                <div class="mb-2">
                                    <div class="form-check form-switch">
                                        <input class="form-check-input" type="checkbox" role="switch" id="aiEnabledSwitch"
                                               data-bind="checked: aiEnabled">
                                        <label class="form-check-label" for="aiEnabledSwitch">Enable AI Report Assistant</label>
                                    </div>
                                    <small class="text-muted d-block">When enabled, an AI-powered assistant will be available in the report designer to help build reports using natural language.</small>
                                </div>
                            </div>
                        </div>
                        <div class="mt-3">
                            <button type="button" id="saveAppSettings" class="btn btn-primary" data-bind="click: saveAppSettings">Save</button>
                        </div>
                    </div>
                </div>
            </div>
            </div>
            <div class="tab-pane fade" id="emailSettings" role="tabpanel" aria-labelledby="email-settings-tab">
                <div data-bind="with: settings">
                    <b>Email</b>
                    <p>How emails are sent. Settings are saved locally.</p>
                    <hr />
                    <div class="col-sm-12 col-lg-10 col-xl-9">
                        <div class="card">
                            <div class="card-body">
                                <div class="col-lg-8">
                                        <div class="mb-3"><b><i class="fa fa-envelope me-1 text-primary"></i> Email Settings</b></div>
                                    <div class="mb-3">
                                        <label class="form-label fw-bold small">Send with</label>
                                        <div class="form-check">
                                            <input class="form-check-input" type="radio" name="emailProvider" id="emailProviderSmtp" value="smtp" data-bind="checked: emailProvider">
                                            <label class="form-check-label" for="emailProviderSmtp">SMTP server</label>
                                        </div>
                                        <div class="form-check">
                                            <input class="form-check-input" type="radio" name="emailProvider" id="emailProviderSendGrid" value="sendgrid" data-bind="checked: emailProvider">
                                            <label class="form-check-label" for="emailProviderSendGrid">SendGrid</label>
                                        </div>
                                    </div>
                                    <div class="row g-2 mb-3">
                                        <div class="col-md-6">
                                            <label class="form-label small fw-bold mb-1">From email</label>
                                            <input class="form-control form-control-sm" type="email" placeholder="reports@yourcompany.com" data-bind="value: emailAddress">
                                        </div>
                                        <div class="col-md-6">
                                            <label class="form-label small fw-bold mb-1">From name</label>
                                            <input class="form-control form-control-sm" placeholder="Reports" data-bind="value: emailName">
                                        </div>
                                    </div>

                                    <!-- ko if: emailProvider() !== 'sendgrid' -->
                                    <div class="row g-2 mb-3">
                                        <div class="col-md-8">
                                            <label class="form-label small fw-bold mb-1">SMTP server</label>
                                            <input class="form-control form-control-sm" placeholder="smtp.yourcompany.com" data-bind="value: emailServer">
                                        </div>
                                        <div class="col-md-4">
                                            <label class="form-label small fw-bold mb-1">Port</label>
                                            <input class="form-control form-control-sm" type="number" placeholder="587" data-bind="value: emailPort">
                                        </div>
                                        <div class="col-md-6">
                                            <label class="form-label small fw-bold mb-1">User name</label>
                                            <input class="form-control form-control-sm" autocomplete="off" data-bind="value: emailUsername">
                                        </div>
                                        <div class="col-md-6">
                                            <label class="form-label small fw-bold mb-1">Password</label>
                                            <input class="form-control form-control-sm" type="password" autocomplete="new-password" placeholder="Leave as is to keep the saved one" data-bind="value: emailPassword">
                                        </div>
                                        <div class="col-12">
                                            <div class="form-check">
                                                <input class="form-check-input" type="checkbox" id="emailEnableSsl" data-bind="checked: emailEnableSsl">
                                                <label class="form-check-label" for="emailEnableSsl">Use SSL/TLS</label>
                                            </div>
                                        </div>
                                    </div>
                                    <!-- /ko -->

                                    <!-- ko if: emailProvider() === 'sendgrid' -->
                                    <div class="mb-3">
                                        <label class="form-label small fw-bold mb-1">SendGrid API key</label>
                                        <input class="form-control form-control-sm" type="password" autocomplete="new-password" placeholder="Leave as is to keep the saved one" data-bind="value: sendGridApiKey">
                                        <div class="form-text">Needs the Mail Send permission. The From email must be a verified sender in SendGrid.</div>
                                    </div>
                                    <!-- /ko -->

                                        <button type="button" class="btn btn-primary btn-sm" data-bind="click: saveEmailSettings"><i class="fa fa-save"></i> Save Email Settings</button>
                                        <button type="button" class="btn btn-outline-secondary btn-sm ms-1" data-bind="click: openTestEmail"><i class="fa fa-paper-plane"></i> Send Test Email</button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal" id="test-email-modal" tabindex="-1" role="dialog" aria-hidden="true">
                        <div class="modal-dialog" role="document">
                            <div class="modal-content">
                                <div class="modal-header">
                                    <h5 class="modal-title"><i class="fa fa-paper-plane"></i> Send a Test Email</h5>
                                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                                </div>
                                <div class="modal-body">
                                    <label class="form-label small fw-bold mb-1">Send to</label>
                                    <input class="form-control form-control-sm" type="email" placeholder="you@yourcompany.com" data-bind="textInput: testEmailTo, event: { keypress: function(d, e) { if (e.keyCode === 13) { sendTestEmail(); return false; } return true; } }">
                                    <div class="form-text">Uses the saved settings, so save any changes first.</div>
                                </div>
                                <div class="modal-footer">
                                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                                    <button type="button" class="btn btn-primary" data-bind="click: sendTestEmail"><i class="fa fa-paper-plane"></i> Send</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="tab-pane fade" id="subscriptionInfo" role="tabpanel" aria-labelledby="subscription-tab">
                <div data-bind="with: settings">
                    <b>Subscription</b>
                    <p>Your Dotnet Report plan.</p>
                    <hr />
                    <div class="text-muted" data-bind="visible: !subscription() && !subscriptionError()"><i class="fa fa-spinner fa-spin"></i> Loading...</div>
                    <div class="alert alert-danger small py-2" data-bind="visible: subscriptionError, text: subscriptionError"></div>
                    <!-- ko with: subscription -->
                    <div style="max-width: 640px;">
                        <div class="alert py-2 small" data-bind="visible: expired || expiringSoon, css: expired ? 'alert-danger' : 'alert-warning'">
                            <i class="fa fa-exclamation-triangle"></i>
                            <span data-bind="text: expired ? 'Your subscription has expired.' : 'Your subscription ends in ' + daysLeft + (daysLeft === 1 ? ' day.' : ' days.')"></span>
                            Contact us to renew.
                        </div>
                        <div class="card">
                            <div class="card-body">
                                <div class="d-flex align-items-center mb-3">
                                    <div class="me-auto">
                                        <div class="text-muted small">Plan</div>
                                        <div class="fs-4 fw-bold" data-bind="text: plan"></div>
                                    </div>
                                    <span class="badge fs-6" data-bind="css: expired ? 'bg-danger' : isTrial ? 'bg-info text-dark' : 'bg-success', text: expired ? 'Expired' : isTrial ? 'Trial' : 'Active'"></span>
                                </div>
                                <div class="row g-3 small">
                                    <div class="col-sm-6" data-bind="visible: purchased">
                                        <div class="text-muted">Started</div>
                                        <div data-bind="text: purchased"></div>
                                    </div>
                                    <div class="col-sm-6">
                                        <div class="text-muted" data-bind="text: expired ? 'Ended' : 'Renews or ends'"></div>
                                        <div data-bind="text: expires"></div>
                                    </div>
                                    <div class="col-sm-6" data-bind="visible: businessName">
                                        <div class="text-muted">Account</div>
                                        <div data-bind="text: businessName"></div>
                                    </div>
                                    <div class="col-sm-6" data-bind="visible: primaryContact || primaryEmail">
                                        <div class="text-muted">Primary contact</div>
                                        <div data-bind="text: primaryContact"></div>
                                        <div class="text-muted" data-bind="text: primaryEmail"></div>
                                    </div>
                                </div>
                            </div>
                            <div class="card-footer d-flex gap-2">
                                <a class="btn btn-sm btn-primary" href="https://dotnetreport.com" target="_blank" rel="noopener"><i class="fa fa-external-link"></i> Manage subscription</a>
                                <a class="btn btn-sm btn-light" href="https://dotnetreport.com/docs/" target="_blank" rel="noopener"><i class="fa fa-book"></i> Documentation</a>
                            </div>
                        </div>
                    </div>
                    <!-- /ko -->
                </div>
            </div>
            </div>
        </div>

        <div role="tabpanel" class="tab-pane active" id="tablesfields">
            <b data-bind="text: customTableMode() ? 'Custom Tables' : 'Database Tables'"></b>
            <p>
                <span data-bind="visible: $root.customTableMode">
                    Define Custom Tables using SQL Select Query to use in Dotnet Report for Reporting and Analytics.
                </span>
                <span data-bind="hidden: $root.customTableMode">
                    Select Tables or Views from your Database to use in Dotnet Report for Reporting and Analytics.
                </span>
            </p>

            <div data-bind="with: Tables">
                <input type="text" class="form-control input-sm" placeholder="Filter Tables..." data-bind="value: tableFilter, valueUpdate: 'afterkeydown'" style="float: left; width: 180px; margin-right: 5px;">
                <button class="btn btn-outline-secondary btn-sm" data-bind="click: clearTableFilter,  visible: tableFilter()!='' && tableFilter()!=null"><span class="fa fa-remove"></span></button>
                <button class="btn btn-outline-secondary btn-sm" data-bind="click: toggleShowAll, hidden: $root.customTableMode() || $root.onlyApi(), text: usedOnly() ? 'Show all' : 'Show used only'">Show used only</button>
                <button class="btn btn-sm btn-primary" data-bind="click: $root.customSql.addNewCustomSqlTable, visible: $root.customTableMode">Add New Custom Table</button>
                <button class="btn btn-sm btn-primary" data-bind="click: $root.loadFromDatabase, hidden: $root.customTableMode() || !$root.onlyApi()">
                    <span class="fa fa-database"></span> Load all Database Tables
                </button>
                <button class="btn btn-sm btn-primary" data-bind="click: $root.visualizeJoins"><span class="fa fa-arrows-h"></span> Visualize Joins</button>
                <button class="btn btn-sm btn-primary" title="Manage Categories" data-bs-toggle="modal" data-bs-target="#category-modal">
                    <span class="fa fa-server"></span> Manage Categories
                </button>
                <div class="btn-group btn-group-sm" role="group">
                    <button type="button" class="btn btn-primary dropdown-toggle" data-bs-toggle="dropdown" aria-expanded="false">
                        <span class="fa fa-exchange"></span> Import / Export
                    </button>
                    <ul class="dropdown-menu">
                        <li>
                            <a class="dropdown-item" href="#" data-bind="click: function() { exportTablesJson(true) }, visible: $root.customTableMode">
                                <span class="fa fa-download"></span> Export Custom Tables
                            </a>
                            <a class="dropdown-item" href="#" data-bind="click: function() { exportTablesJson(false) }, visible: !$root.customTableMode()">
                                <span class="fa fa-download"></span> Export Tables/Views
                            </a>
                        </li>
                        <li>
                            <a class="dropdown-item" href="#" data-bs-toggle="modal" data-bs-target="#uploadTablesFileModal">
                                <span class="fa fa-upload"></span> Import Tables/Views
                            </a>
                        </li>
                    </ul>
                </div>
                <button type="button" class="btn btn-sm btn-outline-secondary"
                        data-bind="click: function() { toggleSelectAll($root.customTableMode()) },
                            text: allSelected($root.customTableMode()) ? 'UnSelect All' : 'Select All'">Select All</button>
                <button class="btn btn-sm btn-primary" title="Saves the tables that are checked" data-bind="click: function() { $root.saveChanges($root.customTableMode()) }">
                    <span class="fa fa-floppy-o"></span> Save Selected Tables
                </button>
            </div>
            <div class="clearfix"></div>
            <hr />

            <div class="row">
                <div class="col-12 col-md-4 col-lg-3 border-end" style="height: 100vh; overflow-y: auto;">
                    <div class="row">
                        <div data-bind="ifnot: $root.customTableMode">
                            <div class="alert alert-info">
                                <span data-bind="text: Tables.model().filter(t => !t.CustomTable()).length"></span> Tables/Views
                                <span data-bind="text: $root.onlyApi() ? 'configured and used' : 'read from database'"></span>
                            </div>
                        </div>
                    </div>
                    <div class="menu g-3" data-bind="foreach: pagedTables">
                        <div class="menu-category card">
                            <div class="card-header clearfix">
                                <div class="checkbox pull-left">
                                    <label>
                                        <input type="checkbox" data-bind="checked: Selected" title="Check to use in Dotnet Report, uncheck to Remove">
                                        <span data-bind="text: TableName, attr: { title: TableName }, click: function() { $root.activeTable($data); }" class="table-name-label" style="cursor: pointer"></span>
                                        <span data-bind="visible: SchemaName, text: SchemaName" title="schema" class="text-muted small"></span>
                                        <span data-bind="visible: IsView" class="label label-sm">(view)</span>
                                    </label>
                                    <button class="btn btn-sm" title="Save this Table" data-bind="click: function() { saveTable($root.keys.AccountApiKey, $root.keys.DatabaseApiKey); }">
                                        <i class="fa fa-floppy-o"></i>
                                    </button>
                                    <button class="btn btn-sm" title="Preview this Table" data-bind="click: function() { previewTable($root.keys.AccountApiKey, $root.keys.DatabaseApiKey); }">
                                        <i class="fa fa-table"></i>
                                    </button>
                                </div>
                                <a class="pull-right" data-bind="click: function() { $root.activeTable($data); }">
                                    <span class="fa fa-chevron-right" style="cursor: pointer"></span>
                                </a>
                            </div>
                        </div>
                    </div>
                    <div class="row mt-3">
                        <div class="d-flex flex-column col-md-12" data-bind="with: pager">
                            <div data-bind="template: 'pager-template', data: $data"></div>
                            <div class="text-muted small mt-0 pt-0" style="padding-left: 3px" data-bind="text: 'Total Records: ' + totalRecords()"></div>
                        </div>
                    </div>
                </div>

                <div class="col-12 col-md-8 col-lg-9" id="tableDetails">
                    <div data-bind="visible: pagedTables().length === 0">
                        <br />
                        <svg style="width:40px;float:left;transform:rotate(-45deg) translateY(6px);transform-origin:center center;" fill="#000000" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" class="icon flat-line"><g stroke-width="0"></g><g stroke-linecap="round" stroke-linejoin="round" stroke="#CCCCCC" stroke-width="0.048"></g><g><path d="M18,21A13.17,13.17,0,0,1,9,8.51V3" style="fill:none;stroke:#000000;stroke-linecap:round;stroke-linejoin:round;stroke-width:2;"></path><polyline points="12 6 9 3 6 6" style="fill:none;stroke:#000000;stroke-linecap:round;stroke-linejoin:round;stroke-width:2;"></polyline></g></svg>
                        <div class="mt-3 fw-bold" style="float:left; padding-left: 5px;">No <span data-bind="visible: $root.customTableMode">Custom </span> Tables added yet, click "<span data-bind="text: customTableMode() ? 'Add New Custom Table' : 'Load All Tables'"></span>" to get started!</div>
                    </div>

                    <div data-bind="visible: !activeTable() && pagedTables().length > 0">
                        <br />
                        <br />
                        <svg style="width:40px;float:left;transform:rotate(-45deg) translateY(6px);transform-origin:center center;" fill="#000000" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" class="icon flat-line"><g stroke-width="0"></g><g stroke-linecap="round" stroke-linejoin="round" stroke="#CCCCCC" stroke-width="0.048"></g><g><path d="M18,21A13.17,13.17,0,0,1,9,8.51V3" style="fill:none;stroke:#000000;stroke-linecap:round;stroke-linejoin:round;stroke-width:2;"></path><polyline points="12 6 9 3 6 6" style="fill:none;stroke:#000000;stroke-linecap:round;stroke-linejoin:round;stroke-width:2;"></polyline></g></svg>
                        <div class="mt-3 fw-bold" style="float:left; padding-left: 5px;">Select a <span data-bind="visible: $root.customTableMode">Custom </span> Table, or "<span data-bind="text: customTableMode() ? 'Add New Custom Table' : 'Load All Tables'"></span>"</div>
                    </div>

                    <div data-bind="with: activeTable">
                        <div class="card my-3">
                            <div class="card-header">
                                <h5>
                                    <input type="checkbox" data-bind="checked: Selected" title="Check to use in Dotnet Report, uncheck to Remove">
                                    <span data-bind="text: TableName"></span>
                                    <span data-bind="visible: IsView" class="label-sm">(view)</span>
                                </h5>
                                <button class="btn btn-sm" title="Save this Table" data-bind="click: function() { saveTable($root.keys.AccountApiKey, $root.keys.DatabaseApiKey); }">
                                    <i class="fa fa-floppy-o"></i> Save Changes
                                </button>
                                <button class="btn btn-sm" title="Preview this Table" data-bind="click: function() { previewTable($root.keys.AccountApiKey, $root.keys.DatabaseApiKey); }">
                                    <i class="fa fa-table"></i> Preview Data
                                </button>
                                <button class="btn btn-sm btn-danger" title="Delete this Table" data-bind="click: function() { deleteTable($root.keys.AccountApiKey, $root.keys.DatabaseApiKey); }">
                                    <i class="fa fa-trash"></i> Remove Table
                                </button>
                            </div>
                            <div class="card-body">
                                <p class="pull-right">
                                    <button class="btn btn-sm" title="Manage Category" data-bs-toggle="modal" data-bs-target="#category-manage-modal" data-bind="click: $root.selectedCategory">
                                        <i class="fa fa-gear"></i>
                                    </button>
                                    <button class="btn btn-sm" title="Manage Role Access" data-bs-toggle="modal" data-bs-target="#role-access-modal" data-bind="click: $root.selectAllowedRoles">
                                        <i class="fa fa-user"></i>
                                    </button>
                                    <button class="btn btn-sm" title="Export this Table" data-bind="click: function() { exportTableJson(); }">
                                        <i class="fa fa-file"></i>
                                    </button>
                                </p>
                                <p>
                                    <label class="label-sm">Display Name</label><br />
                                    <span data-bind="editable: DisplayName"></span>
                                </p>
                                <p>
                                    <label class="label-sm">Schema Name</label><br />
                                    <span data-bind="editable: SchemaName"></span>
                                </p>
                                <p style="display: none;">
                                    <!-- deprecated -->
                                    <label class="label-sm">Account Id Field</label><br />
                                    <span data-bind="editable: AccountIdField"></span>
                                </p>
                                <div class="checkbox">
                                    <label>
                                        <input class="check-box" data-val="true" type="checkbox" value="true" data-bind="checked: DoNotDisplay">
                                        Do Not Display
                                    </label>
                                </div>
                                <div data-bind="if: CustomTable">
                                    <button class="btn btn-sm btn-secondary" data-bind="click: $root.customSql.viewCustomSql.bind($data)">View Custom SQL</button>
                                </div>

                                <div class="d-flex align-items-center justify-content-end gap-2">
                                    <button class="btn btn-sm btn-primary"
                                            data-bind="click: addNewColumn, visible: false">
                                        <i class="fa fa-plus"></i> Add Column
                                    </button>
                                    <label class="label-sm m-0"><span data-bind="text: Columns().length"></span> Columns</label>
                                    <button class="btn btn-sm btn-outline-secondary" data-bind="click: autoFormat, visible: Selected">Auto Format</button>
                                    <button class="btn btn-sm btn-outline-secondary" data-bind="click: autoSort, visible: Selected">Auto Sort</button>
                                    <button class="btn btn-sm btn-outline-secondary" data-bind="click: unselectAllColumns, visible: Selected">Unselect All</button>
                                    <button class="btn btn-sm btn-outline-secondary" data-bind="click: selectAllColumns, visible: Selected">Select All</button>
                                </div>
                            </div>

                            <div class="list-group" data-bind="sortable: { data: Columns, options: { handle: '.sortable', cursor: 'move' }, afterMove: $root.Tables.columnSorted }">
                                <div class="list-group-item">
                                    <div data-bind="if: $parent.DynamicColumns()">
                                        <span data-bind="html: DisplayName, attr: { title: 'DB field is ' + ColumnName() }"></span>
                                    </div>
                                    <div class="checkbox" data-bind="if: !$parent.DynamicColumns()">
                                        <label>
                                            <input type="checkbox" data-bind="checked: Selected, enable: $parent.Selected()">
                                            <span data-bind="editable: DisplayName, attr: { title: 'DB field is ' + ColumnName() }"></span>
                                            <span class="badge text-bg-info text-white" data-bind="text: FieldType"></span>
                                            <label data-bind="visible: PrimaryKey" class="badge text-bg-primary">Primary</label>
                                            <label data-bind="visible: ForeignKey" class="badge text-bg-info text-white">Foreign</label>
                                            <label class="badge text-bg-warning" data-bind="visible: isNew">New</label>
                                        </label>
                                        <button class="btn btn-sm pull-right" data-bs-toggle="modal" data-bs-target="#column-modal" title="All column options" data-bind="click: $root.selectColumn.bind($data, false)">...</button>
                                        <div class="btn btn-sm pull-right sortable">
                                            <span class="fa fa-arrows" aria-hidden="true" title="Drag to reorder"></span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <div role="tabpanel" class="tab-pane" id="relations">
            <b>Relations</b>
            <p>
                Setup your Database Relations for Dotnet Report to produce dynamic queries
            </p>
            <button class="btn btn-sm btn-primary" data-bind="click: ImportRelationsFromDatabase" title="Read the foreign keys defined in your database and add them as joins"><span class="fa fa-database"></span> Import from Database</button>
            <button class="btn btn-sm btn-primary" data-bind="click: AddAllRelations" title="Guess joins from columns ending in Id"><span class="fa fa-magic"></span> Auto Add Joins</button>
            <button class="btn btn-sm btn-primary" data-bind="click: AddJoin"><span class="fa fa-plus"></span> Add new Join</button>
            <button class="btn btn-sm btn-primary" data-bind="click: visualizeJoins"><span class="fa fa-arrows-h"></span> Visualize Joins</button>
            <button class="btn btn-sm btn-primary" data-bind="click: SaveJoins"><span class="fa fa-floppy-o"></span> Save Joins</button>
            <button class="btn btn-sm btn-primary" data-bind="click: DeleteVisibleJoins" title="Delete filtered Joins"><span class="fa fa-trash"></span> Delete Joins</button>
            <div class="btn-group btn-group-sm" role="group">
                <button type="button" class="btn btn-primary dropdown-toggle" data-bs-toggle="dropdown" aria-expanded="false">
                    <span class="fa fa-exchange"></span> Import / Export
                </button>
                <ul class="dropdown-menu">
                    <li>
                        <a class="dropdown-item" href="#" data-bind="click: ExportJoins" title="Export filtered Joins">
                            <span class="fa fa-download"></span> Export Joins
                        </a>
                    </li>
                    <li>
                        <a class="dropdown-item" href="#" data-bs-toggle="modal" data-bs-target="#uploadJoinsFileModal">
                            <span class="fa fa-upload"></span> Import Joins
                        </a>
                    </li>
                </ul>
            </div>
            <hr />
            <div id="form-joins">
                <div class="alert alert-warning" data-bind="visible: isDirty">
                    <div class="d-flex align-items-center justify-content-between">
                        <span>You have unsaved changes. Please be sure to click <b>Save Joins</b> to save your changes.</span>
                        <button class="btn btn-sm btn-primary ms-3" data-bind="click: SaveJoins"><span class="fa fa-floppy-o"></span> Save Joins</button>
                    </div>
                </div>

                <div class="container-fluid">
                    <div class="row fw-bold bg-light border-bottom py-2" data-bind="with: JoinFilters">
                        <!-- Repeat for each column header -->
                        <div class="col-md-1" style="max-width: 40px;"></div>
                        <div class="col-md-2">
                            Primary Table
                            <div class="input-group input-group-sm">
                                <input type="text" class="form-control" data-bind="value: primaryTable, valueUpdate: 'afterkeydown'" placeholder="Search..." />
                                <span class="input-group-text"><i class="fa fa-filter"></i></span>
                            </div>
                        </div>
                        <div class="col-md-2">
                            Field
                            <div class="input-group input-group-sm">
                                <input type="text" class="form-control" data-bind="value: primaryField, valueUpdate: 'afterkeydown'" placeholder="Search..." />
                                <span class="input-group-text"><i class="fa fa-filter"></i></span>
                            </div>
                        </div>
                        <div class="col-md-1">
                            Join Type
                            <div class="input-group input-group-sm">
                                <input type="text" class="form-control" data-bind="value: joinType, valueUpdate: 'afterkeydown'" placeholder="Search...">
                                <span class="input-group-text"><i class="fa fa-filter"></i></span>
                            </div>
                        </div>
                        <div class="col-md-2">
                            Join Table
                            <div class="input-group input-group-sm">
                                <input type="text" class="form-control" data-bind="value: joinTable, valueUpdate: 'afterkeydown'" placeholder="Search...">
                                <span class="input-group-text"><i class="fa fa-filter"></i></span>
                            </div>
                        </div>
                        <div class="col-md-2">
                            Field
                            <div class="input-group input-group-sm">
                                <input type="text" class="form-control" data-bind="value: joinField, valueUpdate: 'afterkeydown'" placeholder="Search...">
                                <span class="input-group-text"><i class="fa fa-filter"></i></span>
                            </div>
                        </div>
                        <div class="col-md-2 text-end">
                            <div data-bind="visible: $root.newJoinsCount() > 0">
                                <div class="form-check form-switch d-inline-block fw-normal mt-4">
                                    <input class="form-check-input" type="checkbox" id="joins-new-only" data-bind="checked: newOnly">
                                    <label class="form-check-label" for="joins-new-only">New only</label>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- New Join Row -->
                    <div class="row bg-info bg-opacity-25 p-2" data-bind="visible: showNewJoinRow">
                        <div class="col-md-1" style="max-width: 40px;"></div>
                        <div class="col-md-2">
                            <select class="form-select" data-bind="options: Tables.availableTables, optionsText: 'DisplayName', value: NewJoin().JoinTable, optionsCaption: 'Pick a table...'"></select>
                        </div>
                        <div class="col-md-2" data-bind="with: NewJoin().JoinTable">
                            <select class="form-select" data-bind="options: availableColumns, optionsText: 'DisplayName', optionsCaption: 'Pick a field...', optionsValue: 'ColumnName', value: $root.NewJoin().FieldName"></select>
                        </div>
                        <div class="col-md-1">
                            <select class="form-select" data-bind="options: $root.JoinTypes, value: NewJoin().JoinType"></select>
                        </div>
                        <div class="col-md-2">
                            <select class="form-select" data-bind="options: NewJoin().OtherTables, optionsText: 'DisplayName', value: NewJoin().OtherTable, optionsCaption: 'Pick a table...'"></select>
                        </div>
                        <div class="col-md-2" data-bind="with: NewJoin().OtherTable">
                            <select class="form-select" data-bind="options: availableColumns, optionsText: 'DisplayName', optionsValue: 'ColumnName', value: $root.NewJoin().JoinFieldName, optionsCaption: 'Pick a field...'"></select>
                        </div>
                        <div class="col-md-2 text-end">
                            <button class="btn btn-success btn-sm" data-bind="click: ConfirmAddJoin">+ Add Join</button>
                        </div>
                    </div>

                    <!-- Existing Join Rows with drag reorder -->
                    <div data-bind="sortable: { data: reorderableJoins, options: { handle: '.join-drag-handle', cursor: 'move' }, afterMove: $root.joinSorted }">
                        <div class="row align-items-center border-bottom py-2">
                            <div class="col-md-1 text-center" style="max-width: 40px;">
                                <span class="btn btn-sm btn-outline-secondary join-drag-handle" title="Drag to reorder"><i class="fa fa-bars"></i></span>
                            </div>
                            <div class="col-md-2">
                                <select class="form-select" data-bind="options: $root.Tables.availableTables, optionsText: 'DisplayName', value: JoinTable"></select>
                            </div>
                            <div class="col-md-2" data-bind="with: JoinTable">
                                <select class="form-select" data-bind="options: availableColumns, optionsText: 'DisplayName', optionsValue: 'ColumnName', value: $parent.FieldName"></select>
                            </div>
                            <div class="col-md-1">
                                <select class="form-select" data-bind="options: $root.JoinTypes, value: JoinType"></select>
                            </div>
                            <div class="col-md-2">
                                <select class="form-select" data-bind="options: OtherTables, optionsText: 'DisplayName', value: OtherTable"></select>
                            </div>
                            <div class="col-md-2" data-bind="with: OtherTable">
                                <select class="form-select" data-bind="options: availableColumns, optionsText: 'DisplayName', optionsValue: 'ColumnName', value: $parent.JoinFieldName"></select>
                            </div>
                            <div class="col-md-2 text-end">
                                <span class="badge bg-warning text-dark me-2"
                                      data-bind="visible: isNew"
                                      data-bs-toggle="tooltip"
                                      title="New record added or imported, not saved yet">
                                    <i class="fa fa-warning"></i> New
                                </span>
                                <button class="btn btn-outline-secondary btn-sm me-1" title="Add another condition to this join (AND)" data-bind="click: addCondition">+ AND</button>
                                <button class="btn btn-secondary btn-sm" data-bind="click: DeleteJoin">Delete</button>
                            </div>
                            <!-- ko foreach: Conditions -->
                            <div class="col-12">
                                <div class="row align-items-center mt-1">
                                    <div class="col-md-1" style="max-width: 40px;"></div>
                                    <div class="col-md-2 text-end small text-muted fw-bold">AND</div>
                                    <div class="col-md-2" data-bind="with: $parent.JoinTable">
                                        <select class="form-select form-select-sm" data-bind="options: availableColumns, optionsText: 'DisplayName', optionsValue: 'ColumnName', optionsCaption: 'Choose field', value: $parent.FieldName"></select>
                                    </div>
                                    <div class="col-md-1 text-center">=</div>
                                    <div class="col-md-2 small text-muted" data-bind="text: $parent.OtherTable() ? $parent.OtherTable().DisplayName() : ''"></div>
                                    <div class="col-md-2" data-bind="with: $parent.OtherTable">
                                        <select class="form-select form-select-sm" data-bind="options: availableColumns, optionsText: 'DisplayName', optionsValue: 'ColumnName', optionsCaption: 'Choose field', value: $parent.JoinFieldName"></select>
                                    </div>
                                    <div class="col-md-2 text-end">
                                        <button class="btn btn-link btn-sm text-danger p-0" title="Remove this condition" data-bind="click: $parent.removeCondition"><i class="fa fa-times"></i></button>
                                    </div>
                                </div>
                            </div>
                            <!-- /ko -->
                        </div>
                    </div>
                </div>

                <div class="row mt-3">                    
                    <div class="d-flex flex-row align-items-center col-md-12" data-bind="with: joinsPager">                        
                        <div data-bind="template: 'pager-template', data: $data"></div>
                        <div class="text-muted small mt-0 pt-0" style="padding-left: 3px" data-bind="text: 'Total Records: ' + totalRecords()"></div>
                    </div>
                </div>
            </div>
            <br />
            <br />
        </div>
        <div id="procedure" class="tab-pane">
            <b>Stored Procedures</b>
            <p>
                Select and manage Stored Procedures to use in Dotnet Report for more complex and coded Reports
            </p>
            <button class="btn btn-sm btn-primary" data-bs-toggle="modal" data-bs-target="#procedure-modal"><span class="fa fa-plus"></span> Add Stored Procs from database</button>
            <button class="btn btn-sm btn-primary" data-bs-toggle="modal" data-bs-target="#uploadStoredProceduresFileModal" aria-haspopup="true" aria-expanded="false">
                <span class="fa fa-file"></span> Import Stored Procedures
            </button>
            <hr />
            <div data-bind="if: Procedures.savedProcedures().length == 0">
                <br />
                No Stored Procedures have been setup yet.
            </div>
            <div class="row" data-bind="if: Procedures.savedProcedures().length > 0">
                <!-- Left Panel for Stored Procedure Names -->
                <div class="col-12 col-md-4 col-lg-3 border-end" style="height: 100vh; overflow-y: auto;">
                    <div class="menu g-3" data-bind="foreach: Procedures.savedProcedures"">
                        <div class="menu-category card">
                            <div class="card-header clearfix">
                                <div class="pull-left">
                                    <label>
                                        <span data-bind="text: TableName, click: function() { $root.activeProcedure($data); }" style="cursor: pointer"></span>
                                    </label>
                                    <button class="btn btn-sm" title="Save this Procedure" data-bind="click: function() { $root.saveProcedure($data.TableName, false); }">
                                        <span class="fa fa-save"></span>
                                    </button>
                                    <button class="btn btn-sm" title="Delete this Procedure" data-bind="click: function() { $data.deleteTable($root.keys.AccountApiKey, $root.keys.DatabaseApiKey); }">
                                        <span class="fa fa-trash"></span>
                                    </button>
                                </div>
                                <!-- Click to activate procedure -->
                                <a class="pull-right" data-bind="click: function() { $root.activeProcedure($data); }">
                                    <span class="fa fa-chevron-right" style="cursor: pointer"></span>
                                </a>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Right Panel for Stored Procedure Details -->
                <div class="col-12 col-md-8 col-lg-9" id="procDetails">
                    <div data-bind="with: activeProcedure">
                        <div class="card my-3">
                            <div class="card-header">
                                <h5 data-bind="text: TableName"></h5>
                                <button class="btn btn-sm" title="Save this Procedure" data-bind="click: function() { $root.saveProcedure($data.TableName, false); }">
                                    <span class="fa fa-save"></span> Save Changes
                                </button>
                                <button class="btn btn-sm" title="Delete this Procedure" data-bind="click: function() { $data.deleteTable($root.keys.AccountApiKey, $root.keys.DatabaseApiKey); }">
                                    <span class="fa fa-trash"></span> Delete
                                </button>
                            </div>
                            <div class="card-body">
                                <p class="pull-right">
                                    <button class="btn btn-sm" title="Manage Role Access" data-bs-toggle="modal" data-bs-target="#role-access-modal" data-bind="click: $root.selectAllowedRoles">
                                        <i class="fa fa-user"></i>
                                    </button>
                                    <button class="btn btn-sm" title="Export this Procedure" data-bind="click: function() { $root.exportProcedureJson($data.TableName); }">
                                        <i class="fa fa-file"></i>
                                    </button>
                                </p>
                                <p>
                                    <label class="label-sm">Display Name</label><br />
                                    <span data-bind="editable: DisplayName"></span>
                                </p>
                                <p>
                                    <label class="label-sm">Schema Name</label><br />
                                    <span data-bind="editable: SchemaName"></span>
                                </p>
                                <label class="small">Columns</label>
                                <div class="list-group" data-bind="foreach: Columns">
                                    <div class="list-group-item">
                                        <label>
                                            <span data-bind="editable: DisplayName, attr: { title: 'DB field is ' + ColumnName() }"></span>
                                            <span class="badge text-bg-info text-white" data-bind="text: FieldType"></span>
                                        </label>
                                        <button class="btn btn-sm pull-right" data-bs-toggle="modal" data-bs-target="#column-modal" title="All column options" data-bind="click: $root.selectColumn.bind($data, true)">...</button>
                                    </div>
                                </div>
                                <label class="small">Parameters</label>
                                <div class="list-group" data-bind="foreach: Parameters">
                                    <div class="list-group-item">
                                        <label>
                                            <span data-bind="editable: DisplayName, attr: { title: 'DB field is ' + ParameterName() }"></span>
                                            <span class="badge text-bg-info text-white" data-bind="text: ParameterDataTypeString"></span>
                                            &nbsp;&nbsp;
                                            <button class="btn btn-sm btn-primary pull-right" data-bs-toggle="modal" data-bs-target="#parameter-modal" title="All Parameter options" data-bind="click: $root.editParameter">...</button>
                                        </label>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

        </div>
        <div id="manageaccess" class="tab-pane">
            <ul class="nav nav-tabs" id="accessTabs" role="tablist">
                <li class="nav-item" role="presentation">
                    <button class="nav-link active" id="reports-tab" data-bs-toggle="tab" data-bs-target="#reportsAccess" type="button" role="tab">Reports Access</button>
                </li>
                <li class="nav-item" role="presentation">
                    <button class="nav-link" id="folders-tab" data-bs-toggle="tab" data-bs-target="#foldersAccess" type="button" role="tab">Folders Access</button>
                </li>
            </ul>
            <div class="tab-content mt-3">
                <div class="tab-pane fade show active" id="reportsAccess" role="tabpanel" aria-labelledby="reports-tab">
                    <b>Reports Access</b>
                    <p>You can setup access to individual Reports here</p>
                    <div class="mb-2 d-flex gap-2">
                        <div class="mb-2">
                            <button class="btn btn-sm btn-primary" data-bind="click: function() { exportFoldersReportJson() }">
                                <span class="fa fa-download"></span> Export Selected Reports
                            </button>
                        </div>
                        <div class="mb-2">
                            <button class="btn btn-sm btn-primary" data-bs-toggle="modal" data-bs-target="#uploadFileModal">
                                <span class="fa fa-upload"></span> Import Reports
                            </button>
                        </div>     
                        <div class="mb-2">
                            <button class="btn btn-sm btn-primary" data-bs-toggle="modal" data-bs-target="#searchModal">
                                <span class="fa fa-tasks"></span> Bulk Actions
                            </button>
                        </div>
                    </div>
                    <hr />
                    <div data-bind="foreach: reportsAndFolders" class="list-group">
                        <div class="list-group-item">
                            <div class="d-flex justify-content-between">
                                <div>
                                    <input type="checkbox" class="form-check-input"
                                           data-bind="checked: allReportsSelected">
                                    <label data-bind="style: { paddingLeft: (depth * 20) + 'px' }">
                                        <a data-bs-toggle="collapse" data-bind="attr: {href: '#folder-' + folderId }">
                                            <i class="fa fa-folder"></i>&nbsp;<span data-bind="text: folder"></span>
                                        </a>
                                    <span class="text-muted small ms-2" data-bind="visible: depth > 0, text: folderPath"></span>
                                    </label>
                                </div>
                            </div>
                            <div class="collapse" data-bind="attr: {id: 'folder-' + folderId }">
                                <div data-bind="if: reports.length == 0">
                                    No Reports found in this folder
                                </div>
                                <ul class="list-group" data-bind="foreach: reports">
                                    <li class="list-group-item">
                                        <div class="row">
                                            <div class="col-md-6">
                                                <div class="form-check">
                                                    <input class="form-check-input" type="checkbox" data-bind="checked: isSelected" />
                                                    <label class="list-group-item-heading">
                                                        <span class="fa" data-bind="css: reportTypeIcon(reportType)" style="color: #808080"></span>
                                                        <span data-bind="text: reportName"></span>
                                                    </label>
                                                </div>
                                                <div class="small text-muted" data-bind="text: reportDescription"></div>
                                            </div>
                                            <div class="col-md-5">
                                                <div class="d-flex flex-wrap gap-1 align-items-center small">
                                                    <div data-bind="template: { name: 'access-badges', data: $data }"></div>
                                                </div>
                                            </div>
                                            <div class="col-md-1 text-end">
                                                <button type="button" class="btn btn-sm btn-outline-secondary" title="Manage Access" data-bind="click: function() { $root.openAccessModal($data, false); }"><i class="fa fa-key"></i></button>
                                            </div>
                                        </div>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="tab-pane fade" id="foldersAccess" role="tabpanel" aria-labelledby="folders-tab">
                    <b>Folders Access</b>
                    <p>You can setup access to individual Folders here</p>
                    <hr />
                    <div data-bind="foreach: Folders" class="list-group">
                        <div class="list-group-item">
                            <div class="d-flex justify-content-between">
                                <div>
                                    <a data-bs-toggle="collapse" data-bind="attr: {href: '#folderAccess-' + Id }, style: { paddingLeft: ((Depth || 0) * 20) + 'px' }">
                                        <i class="fa fa-folder"></i>&nbsp;<span data-bind="text: FolderName"></span>
                                    </a>
                                    <span class="text-muted small ms-2" data-bind="visible: (Depth || 0) > 0, text: FolderPath"></span>
                                </div>
                            </div>
                            <div class="collapse" data-bind="attr: {id: 'folderAccess-' + Id }">
                                <div class="row align-items-center py-2">
                                    <div class="col-md-10">
                                        <div class="d-flex flex-wrap gap-1 align-items-center small">
                                            <div data-bind="template: { name: 'access-badges', data: $data }"></div>
                                        </div>
                                    </div>
                                    <div class="col-md-2 text-end">
                                        <button type="button" class="btn btn-sm btn-outline-secondary" title="Manage Access" data-bind="click: function() { $root.openAccessModal($data, true); }"><i class="fa fa-key"></i> Manage Access</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="modal" id="setup-access-modal" tabindex="-1" role="dialog" aria-hidden="true">
                <div class="modal-dialog modal-lg" role="document">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title"><i class="fa fa-key"></i> Manage Access <span class="text-muted ms-1" data-bind="text: accessTargetName"></span></h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                        </div>
                        <div class="modal-body">
                            <div data-bind="if: accessTarget()">
                                <div data-bind="template: { name: 'manage-access-template', data: $root.manageAccess }"></div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                            <button type="button" class="btn btn-primary" data-bind="click: saveAccessModal"><i class="fa fa-save"></i> Save Access</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <div role="tabpanel" class="tab-pane" id="functions" data-bind="with: Functions">
            <b>Custom Functions</b>
            <p>
                Create and manage Custom Function that you can use in building Reports and Dashboards
            </p>
            <button class="btn btn-sm btn-primary" data-bind="visible: $root.settings.canAddFunction,click: createNewFunction">Add new Function</button>
            <button class="btn btn-sm btn-primary" data-bind="click: buildCustomFunctions">Rebuild Functions Library</button>
            <br />
            <hr />

            <div class="container-fluid">
                <div class="row">
                    <div class="col-md-3 border-end" style="height: 100vh; overflow-y: auto;">
                        <input id="searchInput" class="form-control mb-2" type="text" placeholder="Search..." data-bind="value: search, valueUpdate: 'input', visible: functions().length > 0">
                        <ul class="list-group" data-bind="foreach: filteredFunctions">
                            <li class="list-group-item d-flex justify-content-between align-items-center">
                                <span data-bind="text: name"></span>
                                <div>
                                    <button class="btn btn-primary btn-sm" data-bind="click: $parent.selectFunction">Edit</button>
                                    <button class="btn btn-danger btn-sm" data-bind="click: function() { $parent.deleteFunction($data) }">Delete</button>
                                </div>
                            </li>
                        </ul>
                        <div data-bind="if: functions().length == 0">
                            No Functions found
                        </div>
                    </div>
                    <div class="col-md-9" data-bind="with: selectedFunction">
                        <div style="padding-left: 10px;">
                            <div class="card">
                                <div class="card-header">
                                    <b>Setup Function</b>
                                </div>
                                <div class="card-body">
                                    <div class="mb-3" data-bind="validationElement: functionName">
                                        <label for="functionName" class="form-label">Function Name</label>
                                        <input id="functionName" class="form-control" required data-bind="value: name, valueUpdate: 'input'" />
                                        <div class="invalid-feedback">Function Name is required.</div>
                                    </div>
                                    <div class="mb-3">
                                        <label for="functionType" class="form-label">Function Type</label>
                                        <select id="functionType" class="form-control" data-bind="value: functionType, event: { change: $parent.updateCodeEditorMode }">
                                            <option value="csharp">C#</option>
                                            <!--<option value="javascript">JavaScript</option>
                                            <option value="sql">SQL</option>-->
                                        </select>
                                    </div>
                                    <div class="mb-3">
                                        <label for="functionDescription" class="form-label">Description</label>
                                        <textarea id="functionDescription" class="form-control" data-bind="value: description, valueUpdate: 'input'" placeholder="Add any helpful description here for the user..."></textarea>
                                    </div>

                                    <div>
                                        <b>Arguments</b>
                                        <table class="table table-bordered">
                                            <thead>
                                                <tr>
                                                    <th></th>
                                                    <th>Name</th>
                                                    <th>Description</th>
                                                    <!--<th>Data Type</th>-->
                                                    <th>Optional</th>
                                                    <th></th>
                                                </tr>
                                            </thead>
                                            <tbody data-bind="foreach: parameters, tableSortable: { data: parameters, placeholder: 'sortable-placeholder' }" />
                                            <tr>
                                                <td> <span class="fa fa-ellipsis-v" aria-hidden="true" title="Drag to reorder"></span></td>
                                                <td>
                                                    <input class="form-control" data-bind="value: parameterName, valueUpdate: 'input'" />
                                                    <span class="text-danger" data-bind="visible: name.hasError, text: name.validationMessage"></span>
                                                </td>
                                                <td><input class="form-control" data-bind="value: description, valueUpdate: 'input'" placeholder="Friendly description for user..." /></td>
                                                <!--<td>
                                                    <select class="form-select" data-bind="value: datatype">
                                                        <option>object</option>
                                                        <option>string</option>
                                                        <option>int</option>
                                                        <option>float</option>
                                                        <option>bool</option>
                                                    </select>
                                                </td>-->
                                                <td> <input type="checkbox" data-bind="checked: required, checkedValue: false, uncheckedValue: true" /></td>
                                                <td><button class="btn btn-sm btn-danger" data-bind="click: $parent.removeParameter">Remove</button></td>
                                            </tr>
                                            </tbody>
                                        </table>
                                        <button class="btn btn-sm btn-primary" data-bind="click: addParameter">Add Argument</button>
                                    </div>
                                    <br />
                                    <div class="mb-3">
                                        <label for="codeEditor" class="form-label">Write the <b>Code</b> for the function below:</label>
                                        <div style="border: 1px solid">
                                            <textarea id="codeEditor" class="code-editor form-control" data-bind="value: code"></textarea>
                                        </div>
                                    </div>
                                    <button class="btn btn-primary" data-bind="click: $parent.saveFunction">Save</button>
                                    <button class="btn btn-secondary" data-bind="click: $parent.cancelEdit">Cancel</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div role="tabpanel" class="tab-pane" id="emailqueries" data-bind="with: emailQueries">
            <div class="d-flex align-items-center mb-2">
                <button class="btn btn-primary btn-sm" data-bind="click: addQuery"><i class="fa fa-plus"></i> Add Email List</button>
                <span class="ms-3 text-muted small">Email lists for scheduled reports. Pick one when you schedule a report.</span>
            </div>
            <div class="alert alert-info py-2 small" data-bind="visible: queries().length === 0">No email lists yet.</div>
            <table class="table table-striped table-sm" data-bind="visible: queries().length > 0">
                <thead>
                    <tr>
                        <th style="width: 22%">Name</th>
                        <th style="width: 28%">Description</th>
                        <th style="width: 12%">Client</th>
                        <th style="width: 28%">Query</th>
                        <th style="width: 10%"></th>
                    </tr>
                </thead>
                <tbody data-bind="foreach: queries">
                    <tr>
                        <td data-bind="text: name"></td>
                        <td data-bind="text: description"></td>
                        <td><span data-bind="text: clientId ? clientId : 'All Clients'"></span></td>
                        <td><code class="small text-truncate d-inline-block" style="max-width: 320px;" data-bind="text: sqlQuery"></code></td>
                        <td class="text-end">
                            <button class="btn btn-sm btn-light" title="Show the emails this list returns" data-bind="click: function() { $parent.previewQuery($data); }"><i class="fa fa-search"></i></button>
                            <button class="btn btn-sm btn-light" title="Edit" data-bind="click: function() { $parent.editQuery($data); }"><i class="fa fa-pencil"></i></button>
                            <button class="btn btn-sm btn-light text-danger" title="Delete" data-bind="click: function() { $parent.deleteQuery($data); }"><i class="fa fa-trash"></i></button>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>

        <div role="tabpanel" class="tab-pane" id="schedules">
            <b>Scheduled Reports</b>
            <p>
                View Schedules setup for sending Reports and Dashboards
            </p>
            <button class="btn btn-sm btn-primary" data-bs-toggle="modal" data-bs-target="#sentHistoryModal" data-bind="click: clearSentHistory">
                <span class="fa fa-history"></span> View Send History
            </button>
            <hr />

            <div class="row">
                <div class="col-md-12">
                    <div data-bind="visible: schedules().length === 0">
                        <i class="fa fa-exclamation-circle"></i> No scheduled Reports or Dashboards available.
                    </div>
                    <div class="table-responsive" data-bind="if: schedules().length > 0">
                        <table class="table table-sm align-middle mb-0 scheduled-reports-table">
                            <thead class="table-light">
                                <tr>
                                    <th><i class="fa fa-file-text-o"></i> Report / Dashboard</th>
                                    <th><i class="fa fa-clock-o"></i> Schedule</th>
                                    <th><i class="fa fa-envelope"></i> Email To</th>
                                    <th><i class="fa fa-file"></i> Format</th>
                                    <th><i class="fa fa-filter"></i> Filter</th>
                                    <th><i class="fa fa-history"></i> Last Run</th>
                                    <th><i class="fa fa-user"></i> User ID</th>
                                    <th><i class="fa fa-globe"></i> Time Zone</th>
                                    <th><i class="fa fa-cogs"></i> Actions</th>
                                </tr>
                            </thead>
                            <tbody class="border-top" data-bind="foreach: scheduleRows">
                                <tr>
                                    <td class="align-middle border-end bg-light" data-bind="css: { 'border-top-0': !isFirst }">
                                        <span class="fw-bold" data-bind="text: isFirst ? name : ''"></span>
                                        <span class="badge" data-bind="visible: isFirst, css: isDashboard ? 'bg-info' : 'bg-secondary', text: isDashboard ? 'Dashboard' : 'Report'"></span>
                                    </td>
                                    <td data-bind="text: item.ScheduleDisplay"></td>
                                    <td class="text-break" data-bind="text: $root.emailQueries.emailToDisplay(item)"></td>
                                    <td data-bind="text: $root.formatDisplay(item.Format)"></td>
                                    <td class="small text-muted" data-bind="text: item.FilterDisplay ? item.FilterDisplay : 'Report default filters'"></td>
                                    <td data-bind="text: item.LastRun"></td>
                                    <td data-bind="text: item.UserId ? item.UserId : 'N/A'"></td>
                                    <td data-bind="text: item.Timezone ? item.Timezone : 'N/A'"></td>
                                    <td class="text-nowrap">
                                        <button class="btn btn-sm btn-outline-secondary" title="Edit Schedule" data-bind="click: function() { $root.editSchedule($data); }">
                                            <i class="fa fa-pencil"></i>
                                        </button>
                                        <button class="btn btn-sm btn-outline-danger" title="Delete Schedule" data-bind="click: function() { $root.deleteSchedule(item); }">
                                            <i class="fa fa-trash"></i>
                                        </button>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>

<!-- Modal -->
<div class="modal" id="column-modal" role="dialog" tabindex="-1">
    <div class="modal-dialog" role="document">
        <div class="modal-content" data-bind="with: editColumn()">
            <div class="modal-header">
                <h4 class="modal-title" id="myModalLabel">
                    Manage
                    <label data-bind="text: ColumnName"></label>
                </h4>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <p>Choose options that will determine how users interact with this column on Reports</p>
                <div class="form-horizontal">

                    <ul class="nav nav-tabs" role="tablist" data-bind="if: $root.isStoredProcColumn() == false">
                        <li role="presentation" class="nav-item"><a class="nav-link active" href="#column-main" aria-controls="home" role="tab" data-bs-toggle="tab">Main Options</a></li>
                        <li role="presentation" class="nav-item"><a class="nav-link" href="#column-foreign" aria-controls="profile" role="tab" data-bs-toggle="tab">Foreign Key Options</a></li>
                        <li role="presentation" class="nav-item"><a class="nav-link" href="#column-filter" aria-controls="procedure" role="tab" data-bs-toggle="tab">Filter Options</a></li>
                    </ul>
                    <div class="tab-content">
                        <br />
                        <div role="tabpanel" class="tab-pane active" id="column-main">
                            <div class="control-group">
                                <div class="form-group row">
                                    <label class="col-md-3 col-sm-3 control-label" for="Display_Name" data-bind="attr:{placeholder:'Ex First Name'}" placeholder="Ex First Name">Display Name</label>
                                    <div class="col-md-6 col-sm-6">
                                        <input class="form-control text-box single-line" data-val="true" data-val-required="The DisplayName field is required." id="DisplayName" name="DisplayName" type="text" value="First Name" data-bind="value: DisplayName, attr:{placeholder:'Ex First Name'}" placeholder="Ex First Name">
                                    </div>
                                    <div class="col-md-3 col-sm-3">
                                        <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="This is a friendly name to display to your users"></span>
                                    </div>
                                </div>
                            </div>
                            <div class="control-group" data-bind="if: $root.isStoredProcColumn() == false">
                                <div class="form-group row">
                                    <label class="col-md-3 col-sm-3 control-label" for="Field_Type" data-bind="">Field Type</label>
                                    <div class="col-md-6 col-sm-6">
                                        <select class="form-select" id="FieldType_SelectedId" name="FieldType.SelectedId" data-bind="value: FieldType">
                                            <option value="Boolean">Boolean</option>
                                            <option value="DateTime">Date Time</option>
                                            <option value="Varchar">Varchar</option>
                                            <option value="Money">Money</option>
                                            <option value="Int">Int</option>
                                            <option value="Double">Double</option>
                                            <option value="Json">Json</option>
                                            <option value="Date">Date Only</option>
                                            <option value="Time">Time Only</option>
                                            <option value="Percentage">Percentage</option>
                                        </select>
                                    </div>
                                    <div class="col-md-3 col-sm-3">
                                        <span class="field-validation-valid help-inline indent" data-valmsg-for="FieldType" data-valmsg-replace="true"></span>
                                    </div>
                                </div>
                            </div>
                            <div class="control-group" data-bind="if: $root.isStoredProcColumn() == false">
                                <div class="form-group row">
                                    <label class="col-md-3 col-sm-3 control-label" for="Primary_Key" data-bind="">Primary Key</label>
                                    <div class="col-md-6 col-sm-6">
                                        <div class="checkbox">
                                            <label>
                                                <input class="check-box" data-val="true" data-val-required="The PrimaryKey field is required." id="PrimaryKey" name="PrimaryKey" type="checkbox" value="true" data-bind="checked:PrimaryKey"><input name="PrimaryKey" type="hidden" value="false">
                                            </label>
                                        </div>
                                    </div>
                                    <div class="col-md-3 col-sm-3">
                                        <span class="field-validation-valid help-inline indent" data-valmsg-for="PrimaryKey" data-valmsg-replace="true"></span>
                                    </div>
                                </div>
                            </div>
                            <div class="control-group">
                                <div class="form-group row">
                                    <label class="col-md-3 col-sm-3 control-label" data-bind="">Do Not Display</label>
                                    <div class="col-md-6 col-sm-6">
                                        <div class="checkbox">
                                            <label>
                                                <input class="check-box" data-val="true" type="checkbox" value="true" data-bind="checked:DoNotDisplay">
                                            </label>
                                        </div>
                                    </div>
                                    <div class="col-md-3 col-sm-3">
                                        <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="If this is checked, the column will not be displayed on Report Designer, but can still be used on Global Data Filters"></span>
                                    </div>
                                </div>
                            </div>

                            <div class="control-group" data-bind="if: FieldType() == 'Json'">
                                <div class="form-group row">
                                    <label class="col-md-3 col-sm-3 control-label">JSON Data Structure</label>
                                    <div class="col-md-6 col-sm-6">
                                        <textarea class="form-control text-box single-line" data-val="true" data-val-required="The DisplayName field is required." data-bind="value: JsonStructure, attr:{placeholder:'Please paste in Sample Json with all columns for this JSON data field'}" rows="5"></textarea>
                                    </div>
                                    <div class="col-md-3 col-sm-3">
                                        <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="You can paste in a sample Json blob with all the columns you want to use in this field"></span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div role="tabpanel" class="tab-pane" id="column-filter">
                            <div class="control-group" data-bind="if: $root.isStoredProcColumn() == false">
                                <div class="form-group row">
                                    <label class="col-md-4 col-sm-4 control-label" data-bind="">Require Filter if Column is selected</label>
                                    <div class="col-md-6 col-sm-6">
                                        <div class="checkbox">
                                            <label>
                                                <input class="check-box" data-val="true" type="checkbox" value="true" data-bind="checked:ForceFilter">
                                            </label>
                                        </div>
                                    </div>
                                    <div class="col-md-2 col-sm-2">
                                        <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="If this is checked, the column will always require the user to pick a filtered value"></span>
                                    </div>
                                </div>
                            </div>
                            <div class="control-group" data-bind="if: $root.isStoredProcColumn() == false">
                                <div class="form-group row">
                                    <label class="col-md-4 col-sm-4 control-label" data-bind="">Require Filter if Table is selected</label>
                                    <div class="col-md-6 col-sm-6">
                                        <div class="checkbox">
                                            <label>
                                                <input class="check-box" data-val="true" type="checkbox" value="true" data-bind="checked:ForceFilterForTable">
                                            </label>
                                        </div>
                                    </div>
                                    <div class="col-md-2 col-sm-2">
                                        <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="If this is checked, the report will always require the user to pick a filter value if user picks the column in report"></span>
                                    </div>
                                </div>
                            </div>
                            <div class="control-group" data-bind="if: FieldType() == 'DateTime'">
                                <div class="form-group row">
                                    <label class="col-md-4 col-sm-4 control-label" data-bind="">Restrict Filter Date Range</label>
                                    <div class="col-md-1 col-sm-1">
                                        <input class="check-box" type="checkbox" data-bind="checked: restrictDateRangeFilter" />
                                    </div>
                                    <div class="col-md-2 col-sm-2" data-bind="if: restrictDateRangeFilter">
                                        <input class="form-control" type="number" data-bind="value: restrictDateRangeNumber" />
                                    </div>
                                    <div class="col-md-3 col-sm-3" data-bind="if: restrictDateRangeFilter">
                                        <select class="form-select" data-bind="value: restrictDateRangeValue">
                                            <option value="Days">Day(s)</option>
                                            <option value="Months">Month(s)</option>
                                            <option value="Years">Year(s)</option>
                                        </select>
                                    </div>
                                    <div class="col-md-2 col-sm-2">
                                        <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="If this is selected, user will not be able to pick date range larger than this selection"></span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div role="tabpanel" class="tab-pane" id="column-foreign">
                            <div class="control-group" data-bind="if: $root.isStoredProcColumn() == false">
                                <div class="form-group row">
                                    <label class="col-md-3 col-sm-3 control-label" data-bind="">Foreign Key</label>
                                    <div class="col-md-6 col-sm-6">
                                        <div class="checkbox">
                                            <label>
                                                <input class="check-box" data-val="true" data-val-required="The ForeignKey field is required." id="ForeignKey" name="ForeignKey" type="checkbox" value="true" data-bind="checked:ForeignKey"><input name="ForeignKey" type="hidden" value="false">
                                            </label>
                                        </div>
                                    </div>
                                    <div class="col-md-3 col-sm-3">
                                        <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="Foreign keys allows friendly selection in Filters using a Dropdown List"></span>
                                    </div>
                                </div>
                            </div>
                            <div class="control-group" data-bind="if: $root.isStoredProcColumn() == false">
                                <div class="form-group row">
                                    <label class="col-md-3 col-sm-3 control-label" data-bind="visible:ForeignKey(), attr: {required: ForeignKey()?'True':null, placeholder: 'Ex tblEmployees'}" placeholder="Ex tblEmployees" style="display: none;">Foreign Table</label>
                                    <div class="col-md-6 col-sm-6">
                                        <select class="form-select" data-bind="value: JoinTable, visible:ForeignKey(), options: $root.Tables.availableTables, optionsText: 'TableName'" placeholder="Ex tblEmployees" style="display: none;"></select>

                                    </div>
                                    <div class="col-md-3 col-sm-3">
                                        <span class="field-validation-valid help-inline indent" data-valmsg-for="ForeignTable" data-valmsg-replace="true"></span>
                                    </div>
                                </div>
                            </div>
                            <div class="control-group" data-bind="if: $root.isStoredProcColumn() == false">
                                <div class="form-group row">
                                    <label class="col-md-3 col-sm-3 control-label" data-bind="visible:ForeignKey(), attr: {required: ForeignKey()?'True':null}" style="display: none;">Foreign Join</label>
                                    <div class="col-md-6 col-sm-6">
                                        <select class="form-select" id="ForeignJoin_SelectedId" name="ForeignJoin.SelectedId" data-bind="value: ForeignJoin, visible:ForeignKey(), attr: {required: ForeignKey()?'True':null}" style="display: none;">
                                            <option selected="selected" value="Inner">Inner</option>
                                            <option value="Left">Left</option>
                                            <option value="Right">Right</option>
                                        </select>
                                    </div>
                                    <div class="col-md-3 col-sm-3">
                                        <span class="field-validation-valid help-inline indent" data-valmsg-for="ForeignJoin" data-valmsg-replace="true"></span>
                                    </div>
                                </div>
                            </div>
                            <div class="control-group" data-bind="if: $root.isStoredProcColumn() == false">
                                <div class="form-group row">
                                    <label class="col-md-3 col-sm-3 control-label" data-bind="visible:ForeignKey(), attr: {required: ForeignKey()?'True':null, placeholder: 'Ex EmployeeId'}" placeholder="Ex EmployeeId" style="display: none;">Foreign Key Field</label>
                                    <div class="col-md-6 col-sm-6">
                                        <select class="form-select" id="ForeignKeyField" name="ForeignKeyField" data-bind="options: JoinTable().Columns, optionsText: 'ColumnName', optionsValue: 'ColumnName', value: ForeignKeyField, visible:ForeignKey(), attr: {required: ForeignKey()?'True':null}" placeholder="Ex EmployeeId" style="display: none;"></select>
                                    </div>
                                    <div class="col-md-3 col-sm-3">
                                        <span data-bind="visible:ForeignKey()" data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" style="display: none;" title="Foreign Key field is a Column from the Foreign table which is used as the Key field"></span>
                                    </div>
                                </div>
                            </div>
                            <div class="control-group" data-bind="if: $root.isStoredProcColumn() == false">
                                <div class="form-group row">
                                    <label class="col-md-3 col-sm-3 control-label" data-bind="visible:ForeignKey(), attr: {required: ForeignKey()?'True':null, placeholder: 'Ex EmployeeName'}" placeholder="Ex EmployeeName" style="display: none;">Foreign Value Field</label>
                                    <div class="col-md-6 col-sm-6">
                                        <select class="form-select" id="ForeignValueField" name="ForeignValueField" data-bind="options: JoinTable().Columns, optionsText: 'ColumnName', optionsValue: 'ColumnName', value: ForeignValueField, visible:ForeignKey(), attr: {required: ForeignKey()?'True':null}" placeholder="Ex EmployeeName" style="display: none;"></select>
                                    </div>
                                    <div class="col-md-3 col-sm-3">
                                        <span data-bind="visible:ForeignKey()" data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" style="display: none;" title="Foreign Value field is a Column from the Foreign table which is used to display the value to the User in the Report Designer"></span>
                                    </div>
                                </div>
                            </div>

                            <div data-bind="if: ForeignKey">
                                <div class="control-group">
                                    <div class="form-group row">
                                        <label class="col-md-3 col-sm-3 control-label">Only for Filter?</label>
                                        <div class="col-md-6 col-sm-6">
                                            <div class="checkbox">
                                                <label>
                                                    <input class="check-box" type="checkbox" data-bind="checked:ForeignFilterOnly">
                                                </label>
                                            </div>
                                        </div>
                                        <div class="col-md-3 col-sm-3">
                                            <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="Check this option if you would like to use this for Filtering only, and not for SQL Joins"></span>
                                        </div>
                                    </div>
                                </div>

                                <div class="alert alert-info">
                                    You can setup a cascading filter by setting up a parent for the foreign key below
                                </div>
                                <div class="control-group">
                                    <div class="form-group row">
                                        <label class="col-md-3 col-sm-3 control-label">Setup Foreign Key Parent?</label>
                                        <div class="col-md-6 col-sm-6">
                                            <div class="checkbox">
                                                <label>
                                                    <input class="check-box" type="checkbox" data-bind="checked:ForeignParentKey">
                                                </label>
                                            </div>
                                        </div>
                                        <div class="col-md-3 col-sm-3">
                                            <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="Foreign keys parent allows cascading dropdown selection in Filters"></span>
                                        </div>
                                    </div>
                                </div>
                                <div class="control-group">
                                    <div class="form-group row">
                                        <label class="col-md-3 col-sm-3 control-label" data-bind="visible:ForeignParentKey(), attr: {required: ForeignParentKey()?'True':null, placeholder: 'Ex tblEmployees'}" placeholder="Ex tblEmployees" style="display: none;">Parent Table</label>
                                        <div class="col-md-6 col-sm-6">
                                            <select class="form-select" data-bind="value: ForeignJoinTable, visible:ForeignParentKey(), options: $root.Tables.model, optionsText: 'TableName'" placeholder="Ex tblEmployees" style="display: none;"></select>

                                        </div>
                                        <div class="col-md-3 col-sm-3">
                                            <span class="field-validation-valid help-inline indent" data-valmsg-for="ForeignJoinTable" data-valmsg-replace="true"></span>
                                        </div>
                                    </div>
                                </div>

                                <div class="control-group" data-bind="visible:ForeignParentKey()" style="display: none;">
                                    <div class="form-group row">
                                        <label class="col-md-3 col-sm-3 control-label" data-bind="attr: {required: ForeignParentKey()?'True':null, placeholder: 'Ex EmployeeId'}">Parent Key Field</label>
                                        <div class="col-md-6 col-sm-6">
                                            <select class="form-select" data-bind="options: ForeignJoinTable().Columns, optionsText: 'ColumnName', optionsValue: 'ColumnName', value: ForeignParentKeyField, attr: {required: ForeignParentKey()?'True':null}" placeholder="Ex EmployeeId"></select>
                                        </div>
                                        <div class="col-md-3 col-sm-3">
                                            <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="Parent Key field is a Column from the Parent table which is used as the key in cascading filters"></span>
                                        </div>
                                    </div>
                                </div>
                                <div class="control-group" data-bind="visible:ForeignParentKey()" style="display: none;">
                                    <div class="form-group row">
                                        <label class="col-md-3 col-sm-3 control-label" data-bind="attr: {required: ForeignParentKey()?'True':null, placeholder: 'Ex EmployeeName'}">Parent Value Field</label>
                                        <div class="col-md-6 col-sm-6">
                                            <select class="form-select" data-bind="options: ForeignJoinTable().Columns, optionsText: 'ColumnName', optionsValue: 'ColumnName', value: ForeignParentValueField, attr: {required: ForeignParentKey()?'True':null}" placeholder="Ex EmployeeName"></select>
                                        </div>
                                        <div class="col-md-3 col-sm-3">
                                            <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="Parent Value field is a Column from the Parent table which is used to display the value to the User in the Report Designer for cascading filters"></span>
                                        </div>
                                    </div>
                                </div>
                                <div class="control-group" data-bind="visible:ForeignParentKey()" style="display: none;">
                                    <div class="form-group row">
                                        <label class="col-md-3 col-sm-3 control-label" data-bind="attr: {required: ForeignParentKey()?'True':null, placeholder: 'Ex EmployeeName'}">Foreign Key Filter Field</label>
                                        <div class="col-md-6 col-sm-6">
                                            <select class="form-select" data-bind="options: JoinTable().Columns, optionsText: 'ColumnName', optionsValue: 'ColumnName', value: ForeignParentApplyTo, attr: {required: ForeignParentKey()?'True':null}" placeholder="Ex EmployeeName"></select>
                                        </div>
                                        <div class="col-md-3 col-sm-3">
                                            <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="Foreign Key Filter Value field is a Column from the Foreign table where the selected parent filter will be applied for cascading filters"></span>
                                        </div>
                                    </div>
                                </div>
                                <!--<div class="control-group">
                                    <div class="form-group row">
                                        <label class="col-md-3 col-sm-3 control-label">Require Foreign Key Parent?</label>
                                        <div class="col-md-6 col-sm-6">
                                            <div class="checkbox">
                                                <label>
                                                    <input class="check-box" type="checkbox" data-bind="checked:ForeignParentRequired">
                                                </label>
                                            </div>
                                        </div>
                                        <div class="col-md-3 col-sm-3">
                                            <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="Foreign keys parent can be optional or set to required for cascading filters"></span>
                                        </div>
                                    </div>
                                </div>-->
                            </div>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" title="Manage Role Access" data-bs-toggle="modal" data-bs-target="#role-access-modal" data-bind="click: $root.selectAllowedRoles">
                            <i class="fa fa-user"></i>Manage Role Access
                        </button>
                        <%-- <button type="button" class="btn btn-secondary" data-bs-dismiss="modal" data-bind="click: function(){$root.saveColumn()}">Done</button> --%>
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Done</button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>


<div class="modal" id="import-joins-modal" tabindex="-1" role="dialog">
    <div class="modal-dialog modal-lg" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title" data-bind="text: importJoinsTitle"></h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body" style="max-height: 60vh; overflow: auto;">
                <p class="text-muted small">Tick the joins you want to add. Nothing is saved until you click <b>Save Joins</b>.</p>
                <table class="table table-sm table-hover">
                    <thead><tr><th style="width: 40px;"><input type="checkbox" class="form-check-input" title="Select / unselect all" data-bind="checked: importJoinsAllSelected, enable: _.some(importJoins(), function (r) { return r.join; })" /></th><th>Table.Field</th><th></th><th>Join Table.Field</th><th>Status</th></tr></thead>
                    <tbody data-bind="foreach: importJoins">
                        <tr>
                            <td><input type="checkbox" class="form-check-input" data-bind="checked: add, enable: join" /></td>
                            <td data-bind="text: from"></td>
                            <td><i class="fa fa-long-arrow-right"></i></td>
                            <td><span data-bind="text: to"></span> <span class="small text-muted" data-bind="text: conditions"></span></td>
                            <td><span class="badge" data-bind="text: status, css: status === 'New' || status === 'Add AND conditions' ? 'bg-warning text-dark' : (status === 'Already exists' ? 'bg-secondary' : 'bg-light text-dark border')"></span></td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <div class="modal-footer">
                <span class="me-auto text-muted small"><span data-bind="text: importJoinsToAdd().length"></span> selected of <span data-bind="text: importJoins().length"></span></span>
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn btn-primary" data-bind="click: confirmImportJoins, enable: importJoinsToAdd().length > 0">Add Selected</button>
            </div>
        </div>
    </div>
</div>

<div class="modal" id="joinModal" tabindex="-1" role="dialog">
    <div class="modal-dialog modal-lg" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title">Joins Diagram</h5>
                <select class="form-select form-select-sm ms-3" style="width: 260px;" title="Show only joins for one table"
                        data-bind="options: Tables.availableTables, optionsText: 'DisplayName', optionsValue: 'Id', optionsCaption: 'All tables', value: diagramTableFilter"></select>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body" style="max-height:800px;overflow:auto;">
                <div id="joinDiagram" style="width:2000px;height:1200px;position:relative;border:1px solid #ccc;"></div>
            </div>
        </div>
    </div>
</div>


<div class="modal" id="procedure-modal" role="dialog" tabindex="-2">
    <div class="modal-dialog modal-lg" role="document">
        <div class="modal-content ">
            <div class="modal-header">
                <h4 class="modal-title">Add Stored Proc</h4>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <div class="row">
                    <label class="col-md-2 control-label">
                        Search for
                    </label>
                    <div class="col-md-6">
                        <input type="text" class="form-control" data-bind="value: searchProcedureTerm" placeholder="Search stored procedures by name" />
                    </div>
                    <div class="col-md-2">
                        <button class="btn btn-primary" data-bind="click: searchStoredProcedure">Search</button>
                    </div>
                </div>
                <br />
                <div class="menu g-3" style="margin-left: 20px;" data-bind="foreach: foundProcedures">
                    <div class="menu-category card" style="float:left">
                        <div class="card-header clearfix" style="">
                            <div class="pull-left">
                                <label>
                                    <span data-bind="text: TableName"></span>
                                    <span class="label-xs">Procedure</span>
                                </label>
                                <button class="btn btn-sm" title="Save this Procedure" data-bind="click: function(){$root.saveProcedure($data.TableName, true);}">
                                    <span class="fa fa-save"></span>
                                </button>
                            </div>
                            <a class="pull-right" data-bs-toggle="collapse" data-bind="attr: {'data-bs-target': '#sp_'+$index()}">
                                <span class="fa fa-chevron-down"></span>
                            </a>
                        </div>
                        <div data-bind="attr: {id: 'sp_'+$index()}" class="panel-collapse collapse in">
                            <div class="card-body">
                                Display Name<br />
                                <span data-bind="editable: DisplayName"></span>
                                <label class="small">Columns</label>

                                <div class="list-group" data-bind="foreach: Columns">
                                    <div class="list-group-item">
                                        <span data-bind="editable: DisplayName"></span>
                                        <span class="badge text-bg-info text-white" data-bind="text: FieldType"></span>
                                    </div>
                                </div>
                                <label class="small">Parameters</label>

                                <div class="list-group" data-bind="foreach: Parameters">
                                    <div class="list-group-item">
                                        <span data-bind="editable: DisplayName"></span>
                                        <span class="badge text-bg-info text-white" data-bind="text: ParameterDataTypeString"></span><br />
                                        Default Value: <span data-bind="editable: ParameterValue"></span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-primary" data-bs-dismiss="modal">Done</button>
            </div>
        </div>
    </div>
</div>

<div class="modal" id="parameter-modal" role="dialog" tabindex="-1">
    <div class="modal-dialog" role="document">
        <div class="modal-content" data-bind="with: editParameter()">
            <div class="modal-header">
                <h4 class="modal-title" id="myModalLabel">
                    Manage
                    <label data-bind="text: ParameterName"></label>
                </h4>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <p>Choose options that will determine how users interact with this parameter on Reports</p>
                <div class="form-horizontal">
                    <div class="control-group">
                        <div class="form-group row">
                            <label class="col-md-3 col-sm-3 control-label" data-bind="attr:{placeholder:'Ex First Name'}" placeholder="Ex First Name">Display Name</label>
                            <div class="col-md-6 col-sm-6">
                                <input class="form-control text-box single-line" data-val="true" data-val-required="The DisplayName field is required." name="DisplayName" type="text" value="First Name" data-bind="value: DisplayName, attr:{placeholder:'Ex First Name'}" placeholder="Ex First Name">
                            </div>
                            <div class="col-md-3 col-sm-3">
                                <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="This is a friendly name to display to your users"></span>
                            </div>
                        </div>
                    </div>
                    <div class="control-group">
                        <div class="form-group row">
                            <label class="col-md-3 col-sm-3 control-label">Default Value</label>
                            <div class="col-md-6 col-sm-6">
                                <span data-bind="editable: ParameterValue"></span>
                            </div>
                        </div>
                    </div>
                    <div class="control-group">
                        <div class="form-group row">
                            <label class="col-md-3 col-sm-3 control-label" data-bind="">Hidden Parameter</label>
                            <div class="col-md-6 col-sm-6">
                                <div class="checkbox">
                                    <label>
                                        <input class="check-box" data-val="true" type="checkbox" value="true" data-bind="checked: Hidden, enable: ParameterValue">
                                    </label>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="control-group">
                        <div class="form-group row">
                            <label class="col-md-3 col-sm-3 control-label" data-bind="">Required</label>
                            <div class="col-md-6 col-sm-6">
                                <div class="checkbox">
                                    <label>
                                        <input class="check-box" data-val="true" type="checkbox" value="true" data-bind="checked:Required">
                                    </label>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="control-group">
                        <div class="form-group row">
                            <label class="col-md-3 col-sm-3 control-label" data-bind="">Use Lookup Table</label>
                            <div class="col-md-6 col-sm-6">
                                <div class="checkbox">
                                    <label>
                                        <input class="check-box" data-val="true" name="ForeignKey" type="checkbox" value="true" data-bind="checked:ForeignKey"><input name="ForeignKey" type="hidden" value="false">
                                    </label>
                                </div>
                            </div>
                            <div class="col-md-3 col-sm-3">
                                <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="Using lookup table allows friendly selection in report using a Dropdown List"></span>
                            </div>
                        </div>
                    </div>
                    <div class="control-group">
                        <div class="form-group row">
                            <label class="col-md-3 col-sm-3 control-label" data-bind="visible:ForeignKey(), attr: {required: ForeignKey()?'True':null, placeholder: 'Ex tblEmployees'}" placeholder="Ex tblEmployees" style="display: none;">Lookup Table</label>
                            <div class="col-md-6 col-sm-6">
                                <select class="form-select" data-bind="value: JoinTable, visible:ForeignKey(), options: $root.Procedures.tables, optionsText: 'TableName'" placeholder="Ex tblEmployees" style="display: none;"></select>

                            </div>
                            <div class="col-md-3 col-sm-3">
                                <span class="field-validation-valid help-inline indent" data-valmsg-for="ForeignTable" data-valmsg-replace="true"></span>
                            </div>
                        </div>
                    </div>
                    <div class="control-group">
                        <div class="form-group row">
                            <label class="col-md-3 col-sm-3 control-label" data-bind="visible:ForeignKey(), attr: {required: ForeignKey()?'True':null, placeholder: 'Ex EmployeeId'}" placeholder="Ex EmployeeId" style="display: none;">Lookup Key Field</label>
                            <div class="col-md-6 col-sm-6">
                                <select class="form-select" name="ForeignKeyField" data-bind="options: JoinTable().Columns, optionsText: 'ColumnName', optionsValue: 'ColumnName', value: ForeignKeyField, visible:ForeignKey(), attr: {required: ForeignKey()?'True':null}" placeholder="Ex EmployeeId" style="display: none;"></select>
                            </div>
                            <div class="col-md-3 col-sm-3">
                                <span data-bind="visible:ForeignKey()" data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" style="display: none;" title="Foreign Key field is a Column from the Foreign table which is used as the Key field"></span>
                            </div>
                        </div>
                    </div>
                    <div class="control-group">
                        <div class="form-group row">
                            <label class="col-md-3 col-sm-3 control-label" data-bind="visible:ForeignKey(), attr: {required: ForeignKey()?'True':null, placeholder: 'Ex EmployeeName'}" placeholder="Ex EmployeeName" style="display: none;">Lookup Value Field</label>
                            <div class="col-md-6 col-sm-6">
                                <select class="form-select" name="ForeignValueField" data-bind="options: JoinTable().Columns, optionsText: 'ColumnName', optionsValue: 'ColumnName', value: ForeignValueField, visible:ForeignKey(), attr: {required: ForeignKey()?'True':null}" placeholder="Ex EmployeeName" style="display: none;"></select>
                            </div>
                            <div class="col-md-3 col-sm-3">
                                <span data-bind="visible:ForeignKey()" data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" style="display: none;" title="Lookup Value field is a Column from the Lookup table which is used to display the value to the User in the Report Designer"></span>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Done</button>
            </div>
        </div>
    </div>
</div>

    <div class="modal" id="role-access-modal" role="dialog" tabindex="-2">
        <div class="modal-dialog" role="document">
            <div class="modal-content" data-bind="with: editAllowedRoles">
                <div class="modal-header">
                    <h4 class="modal-title">Manage Access by Roles</h4>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <p>Choose User Roles that will have Access</p>
                    <p class="small">Note: All Users will have access if no restricted roles are setup</p>
                    <div data-bind="if: $root.allRoles().length === 0">
                        <div class="alert alert-warning">
                            <strong>No roles available.</strong> Please add roles first.
                        </div>
                    </div>
                    <div data-bind="if: $root.allRoles().length > 0">
                        <div class="list-group" data-bind="foreach: $root.allRoles">
                            <div class="list-group-item" style="padding: 2px 10px;">
                                <label>
                                    <input type="checkbox"
                                           data-bind="value: $data,
                                      checked: $root.editAllowedRoles().AllowedRoles" />
                                    <span data-bind="text: $data"></span>
                                </label>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Done</button>
                </div>
            </div>
        </div>
    </div>
    <div class="modal" id="category-manage-modal" role="dialog" tabindex="-2">
        <div class="modal-dialog" role="document">
            <div class="modal-content" data-bind="with: manageCategories">
                <div class="modal-header">
                    <b class="modal-title">Manage Categories for <span data-bind="text: TableName"></span></b>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <div data-bind="visble: $root.Categories().lenth == 0">
                        No categories have been set up yet.
                    </div>
                    <div class="list-group" data-bind="foreach: $root.Categories">
                        <div class="checkbox list-group-item" style="padding-top: 2px; padding-bottom: 2px;">
                            <label>
                                <input type="checkbox" data-bind="checked: $parent.Categories, checkedValue: $data" />
                                <span data-bind="text: Name"></span> <!-- Display category name -->
                            </label>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Done</button>
                </div>
            </div>
        </div>
    </div>


<div class="modal" id="category-modal" role="dialog" tabindex="-2">
    <div class="modal-dialog" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <b class="modal-title">Manage Categories</b>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <p>
                    You can organize the display of tables in the Report Designer by assigning categories here.
                </p>
                <!-- Table for Categories -->
                <table class="table table-bordered">
                    <thead>
                        <tr>
                            <th>Category Name</th>
                            <th>Description</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody data-bind="foreach: $root.Categories">
                        <tr>
                            <td>
                                <input type="text" data-bind="value: Name, visible: $root.editingCategoryIndex() === $index()" class="form-control" />
                                <span id="cat-name" data-bind="text: Name, visible: $root.editingCategoryIndex() !== $index(), attr: { id: Id ? 'cat-name-' + Id :undefined }" style="color: #6c757d;"></span>
                            </td>
                            <td>
                                <input type="text" data-bind="value: Description, visible: $root.editingCategoryIndex() === $index()" class="form-control" />
                                <span id="cat-desc" data-bind="text: Description, visible: $root.editingCategoryIndex() !== $index(), attr: { id: Id ? 'cat-desc-' + Id :undefined }" style="color: #6c757d;"></span>
                            </td>
                            <td class="d-flex">
                                <button class="btn btn-primary btn-sm" data-bind="visible: $root.editingCategoryIndex() !== $index() && Id !== 0, click: function() { $root.toggleEdit($index()) }">
                                    <i class="fa fa-edit"></i>
                                </button>
                                <button class="btn btn-success btn-sm" data-bind="visible: $root.editingCategoryIndex() === $index() && Id !== 0, click: function() { $root.saveCategory($index()) }" style="margin-left: 5px;">
                                    <i class="fa fa-save"></i>
                                </button>
                                <button class="btn btn-danger btn-sm" data-bind="click: $root.removeCategory">
                                    <i class="fa fa-trash"></i>
                                </button>
                            </td>
                        </tr>
                    </tbody>
                    <tfoot>
                        <tr>
                            <td>
                                <input class="form-control" type="text" data-bind="value: $root.newCategoryName" placeholder="Category Name">
                            </td>
                            <td>
                                <input class="form-control" type="text" data-bind="value: $root.newCategoryDescription" placeholder="Description">
                            </td>
                            <td>
                                <button class="btn btn-primary btn-sm" data-bind="click: $root.addCategory">Add</button>
                            </td>
                        </tr>
                    </tfoot>
                </table>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-primary" data-bind="click: $root.saveCategories">Save</button>
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Done</button>
            </div>
        </div>
    </div>
</div>

<div class="clearfix"></div>

<div class="modal" id="connection-setup-modal" tabindex="-1" aria-labelledby="connectionSetupLabel" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content" data-bind="with: DbConfig">
            <div class="modal-header">
                <h5 class="modal-title" id="connectionSetupLabel">Database Connection</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <div class="alert alert-warning small py-2">
                    <i class="fa fa-warning"></i> The connection is saved in appsettings.dotnetreport.json on this server and only used here.
                </div>

                <div class="mb-3 row">
                    <label class="col-md-4 col-form-label">Database Type</label>
                    <div class="col-md-8">
                        <select class="form-select form-select-sm" data-bind="options: types, optionsText: 'text', optionsValue: 'value', value: DatabaseType" required></select>
                    </div>
                </div>

                <div class="mb-3 row">
                    <label class="col-md-4 col-form-label">Connection</label>
                    <div class="col-md-8">
                        <div class="form-check">
                            <input class="form-check-input" type="radio" name="connectionType" id="rbConnectionKey" value="Key" data-bind="checked: ConnectionType">
                            <label class="form-check-label" for="rbConnectionKey">Connection string in appsettings.json</label>
                        </div>
                        <div class="form-check">
                            <input class="form-check-input" type="radio" name="connectionType" id="rbConnectionBuild" value="Build" data-bind="checked: ConnectionType">
                            <label class="form-check-label" for="rbConnectionBuild">Enter the server details</label>
                        </div>
                    </div>
                </div>

                <div data-bind="if: ConnectionType() == 'Key'">
                    <div class="mb-3 row">
                        <label class="col-md-4 col-form-label">Connection Key</label>
                        <div class="col-md-8">
                            <input class="form-control form-control-sm" required type="text" placeholder="Default" data-bind="value: ConnectionKey">
                            <div class="form-text">The name of the connection string in ConnectionStrings in appsettings.json.</div>
                            <div class="invalid-feedback">Connection Key is required.</div>
                        </div>
                    </div>
                </div>

                <div data-bind="if: ConnectionType() == 'Build'">
                    <div data-bind="if: DatabaseType() === 'OleDB'" class="mb-3 row">
                        <label class="col-md-4 col-form-label">Provider Name</label>
                        <div class="col-md-8">
                            <input class="form-control form-control-sm" required type="text" data-bind="value: ProviderName">
                            <div class="invalid-feedback">Database Provider is required.</div>
                        </div>
                    </div>
                    <div class="mb-3 row">
                        <label class="col-md-4 col-form-label">Server</label>
                        <div class="col-md-8">
                            <input class="form-control form-control-sm" required type="text" data-bind="value: DatabaseHost">
                            <div class="invalid-feedback">Database Server/Host is required.</div>
                        </div>
                    </div>
                    <div class="mb-3 row">
                        <label class="col-md-4 col-form-label">Port</label>
                        <div class="col-md-4">
                            <input class="form-control form-control-sm" type="text" placeholder="Default" data-bind="value: DatabasePort">
                        </div>
                    </div>
                    <div class="mb-3 row">
                        <label class="col-md-4 col-form-label">Database Name</label>
                        <div class="col-md-8">
                            <input class="form-control form-control-sm" required type="text" data-bind="value: DatabaseName">
                            <div class="invalid-feedback">Database Name is required.</div>
                        </div>
                    </div>
                    <div class="mb-3 row">
                        <label class="col-md-4 col-form-label">Sign-in</label>
                        <div class="col-md-8">
                            <div class="form-check">
                                <input class="form-check-input" type="radio" name="authenticationType" id="integratedSecurity" value="Integrated" data-bind="checked: AuthenticationType">
                                <label class="form-check-label" for="integratedSecurity">Integrated Security</label>
                            </div>
                            <div class="form-check">
                                <input class="form-check-input" type="radio" name="authenticationType" id="usernameAuthentication" value="Username" data-bind="checked: AuthenticationType">
                                <label class="form-check-label" for="usernameAuthentication">User name and password</label>
                            </div>
                        </div>
                    </div>
                    <div data-bind="if: AuthenticationType() == 'Username'">
                        <div class="mb-3 row">
                            <label class="col-md-4 col-form-label">User Name</label>
                            <div class="col-md-8">
                                <input class="form-control form-control-sm" required type="text" autocomplete="off" data-bind="value: Username">
                                <div class="invalid-feedback">Database Username is required.</div>
                            </div>
                        </div>
                        <div class="mb-3 row">
                            <label class="col-md-4 col-form-label">Password</label>
                            <div class="col-md-8">
                                <input class="form-control form-control-sm" type="password" autocomplete="new-password" data-bind="value: Password, attr: { required: !HasPassword(), placeholder: HasPassword() ? 'Saved, type to replace' : '' }">
                                <div class="invalid-feedback">Database Password is required.</div>
                            </div>
                        </div>
                    </div>
                </div>

            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-outline-primary me-auto" data-bind="click: function() { test($root.keys.AccountApiKey, $root.keys.DatabaseApiKey); }"><i class="fa fa-plug"></i> Test Connection</button>
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn btn-primary" data-bind="click: function() { save($root.keys.AccountApiKey, $root.keys.DatabaseApiKey); }"><i class="fa fa-save"></i> Save</button>
            </div>
        </div>
    </div>
</div>

<div class="modal" id="add-connection-modal" role="dialog">
    <div class="modal-dialog" role="document">
        <div class="modal-content" data-bind="with: newDataConnection">
            <div class="modal-header">
                <h4 class="modal-title"><span data-bind="text: $root.editingDataConnection() ? 'Edit' : 'Add a new'"></span> Workspace</h4>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <p>Choose User Roles that will have Access</p>
                <p class="small">Note: All Users will have access if no restricted roles are setup</p>

                <div class="form-group row">
                    <label class="col-md-3 col-sm-3 control-label">Connection Name</label>
                    <div class="col-md-6 col-sm-6">
                        <input class="form-control text-box" data-val="true" data-val-required="Connection Name is required." type="text" data-bind="value: Name" placeholder="" id="add-conn-name">
                    </div>
                </div>
                <div class="form-group row">
                    <label class="col-md-3 col-sm-3 control-label">Connection Key</label>
                    <div class="col-md-6 col-sm-6">
                        <input class="form-control text-box" data-val="true" data-val-required="Connection Key is required." type="text" data-bind="value: ConnectionKey" placeholder="" id="add-conn-key">
                    </div>
                    <div class="col-md-3 col-sm-3">
                        <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="This is the Connection Key in your application settings for your SQL Connection String"></span>
                    </div>
                </div>
                <div class="form-group row" data-bind="visible: $root.editingDataConnection">
                    <div class="check-box col-md-9 col-sm-9">
                        <label>
                            <input type="checkbox" data-bind="checked: UseSchema">
                            Use Schema
                        </label>
                    </div>
                    <div class="col-md-3 col-sm-3">
                        <span data-bs-toggle="tooltip" data-bs-placement="right" class="fa fa-question-circle helptip" title="Use Schema in SQL when building query"></span>
                    </div>
                </div>
                <div class="form-group row">
                    <label class="col-md-3 col-sm-3 col-form-label">Database Type</label>
                    <div class="col-md-6 col-sm-6">
                        <select class="form-select" data-bind="value: DatabaseType" required>
                            <option>MS SQL</option>
                            <option>MySql</option>
                            <option>PostgreSQL</option>
                            <option>Oracle</option>
                            <option value="OleDB">OleDB/Others</option>
                        </select>
                    </div>
                </div>

                <div class="form-group row" data-bind="hidden: $root.editingDataConnection">
                    <div class="check-box col-md-12">
                        <label>
                            <input type="checkbox" data-bind="checked: copySchema">
                            Copy Schema from existing Connection
                        </label>
                    </div>
                </div>
                <div class="form-group row" data-bind="visible: copySchema">
                    <label class="col-md-3 col-sm-3 control-label">Choose Connection</label>
                    <div class="col-md-6 col-sm-6">
                        <select class="form-select" style="max-width: 300px;" data-bind="options: $root.DataConnections, optionsText: 'DataConnectName', optionsValue: 'DataConnectGuid', value: copyFrom"></select>
                    </div>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bind="click: $root.updateDataConnection, visible: $root.editingDataConnection()">Update</button>
                <button type="button" class="btn btn-secondary" data-bind="click: $root.addDataConnection, visible: !$root.editingDataConnection()">Create</button>
            </div>
        </div>
    </div>
</div>
<div class="clearfix"></div>

<div class="modal" id="data-preview-modal" tabindex="-1" role="dialog" aria-hidden="true">
    <div class="modal-dialog modal-lg">
        <div class="modal-content" data-bind="with: previewData">
            <div class="modal-header">
                <h4 class="modal-title">Preview Table</h4>
                <button type="button" class="btn-close pull-right" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <div style="overflow-x: auto; max-height: 500px; overflow-y: auto;">
                    <table class="table table-striped table-hover table-condensed">
                        <thead style="position: sticky; top: -1px; z-index: 2; background-color: #f8f9fa;">
                            <tr data-bind="foreach: Columns">
                                <th>
                                    <span data-bind="text: ColumnName, attr: { title: DataType.replace('System.', '') }"></span>
                                </th>
                            </tr>
                        </thead>
                        <tbody data-bind="foreach: Rows">
                            <tr data-bind="foreach: Items">
                                <td>
                                    <span data-bind="html: FormattedValue"></span>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    </div>
</div>

<div class="modal" id="custom-sql-modal" tabindex="-1" role="dialog" aria-labelledby="myModalLabel" aria-hidden="true">
    <div class="modal-dialog modal-lg" data-bind="with: customSql">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title">Enter Select SQL for your Data</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <div class="form-group" data-bind="validationElement: customTableName">
                    <label for="custom-table-name">Custom Table Name</label>
                    <input type="text" class="form-control" name="customTableName" placeholder="Enter table name" data-bind="textInput: customTableName" required>
                    <div class="invalid-feedback">Custom Table Name is required.</div>
                </div>
                <div data-bind="visible: useAi">
                    <p id="query-input" class="query-input">
                        Show me&nbsp;
                    </p>
                    <button data-bind="click: buildSqlUsingAi" class="btn btn-primary btn-sm">Process with ChatGPT</button>
                    <button data-bind="click: textQuery.resetQuery" class="btn btn-secondary btn-sm">Start over</button>
                    <hr />
                </div>

                <div class="form-group" data-bind="validationElement: customSql">
                    <label for="custom-sql">Custom SQL</label> |
                    <label>
                        <input type="checkbox" data-bind="checked: dynamicColumns">
                        <span title="Setup a table that returns dynamic columns to pick from">Table with Dynamic Columns</span>
                    </label> |
                    <a href="#" data-bind="click: beautifySql">Beautify Sql</a>
                    <textarea class="form-control" style="height: 240px;" name="customSql" data-bind="textInput: customSql" required></textarea>
                    <div class="invalid-feedback">Custom SQL is required.</div>

                    <div data-bind="if: dynamicColumns">
                        <label>Add SQL code to use the dynamic column</label>
                        <textarea class="form-control" style="height: 240px;" name="columnTranslation" data-bind="textInput: columnTranslation" required></textarea>
                        <label>Pick Values Table</label>
                        <select class="form-select input-medium" data-bind="options: $root.Tables.availableTables, optionsText: 'DisplayName', optionsValue: 'Id', optionsCaption: 'Choose Values Table...', value: dynamicValuesTableId"></select>
                    </div>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn btn-primary" data-bind="click: executeSql">Save changes</button>
            </div>
        </div>
    </div>
</div>

<!-- Import Tables/Views Json File Modal -->
<div class="modal" id="uploadTablesFileModal" tabindex="-1" aria-labelledby="uploadTablesFileModalLabel" aria-hidden="true">
    <div class="modal-dialog">
        <div class="modal-content" data-bind="with: ManageTablesJsonFile">
            <div class="modal-header">
                <h5 class="modal-title" id="uploadTablesFileModalLabel">Import Tables/Views (Previously Exported)</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <div id="dropzone" class="dropzone"
                     data-bind="event: {click: triggerTablesFileInput }"
                     style="border: 2px dashed #007bff; border-radius: 5px; padding: 30px; text-align: center; color: #007bff; cursor: pointer;">
                    click to select Json file
                </div>
                <input type="file" id="tablesFileInputJson" accept=".json" style="display: none;" data-bind="event: { change: handleTablesFileSelect }">
                <div data-bind="visible: fileName">
                    <p>Selected Tables/Views File: <span data-bind="text: fileName"></span></p>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                <button type="button" class="btn btn-primary" data-bind="click: uploadTablesFile">Upload</button>
            </div>
        </div>
    </div>
</div>

<!-- Import Joins Json File Modal -->
<div class="modal" id="uploadJoinsFileModal" tabindex="-1" aria-labelledby="uploadJoinsFileModalLabel" aria-hidden="true">
    <div class="modal-dialog">
        <div class="modal-content" data-bind="with: ManageJoinsJsonFile">
            <div class="modal-header">
                <h5 class="modal-title" id="uploadJoinsFileModalLabel">Import Joins (Previously Exported)</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <div id="dropzone" class="dropzone"
                     data-bind="event: {click: triggerJoinsFileInput }"
                     style="border: 2px dashed #007bff; border-radius: 5px; padding: 30px; text-align: center; color: #007bff; cursor: pointer;">
                    click to select Json file
                </div>
                <input type="file" id="joinsFileInputJson" accept=".json" style="display: none;" data-bind="event: { change: handleJoinsFileSelect }">
                <div data-bind="visible: fileName">
                    <p>Selected Joins File: <span data-bind="text: fileName"></span></p>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                <button type="button" class="btn btn-primary" data-bind="click: uploadJoinsFile">Upload</button>
            </div>
        </div>
    </div>
</div>
<!-- Import StoredProcedures Json File Modal -->
<div class="modal" id="uploadStoredProceduresFileModal" tabindex="-1" aria-labelledby="uploadStoredProceduresFileModalLabel" aria-hidden="true">
    <div class="modal-dialog">
        <div class="modal-content" data-bind="with: ManageStoredProceduresJsonFile">
            <div class="modal-header">
                <h5 class="modal-title" id="uploadStoredProceduresFileModalLabel">Import Stored Procedures (Previously Exported)</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <div id="dropzone" class="dropzone"
                     data-bind="event: {click: triggerStoredProceduresFileInput }"
                     style="border: 2px dashed #007bff; border-radius: 5px; padding: 30px; text-align: center; color: #007bff; cursor: pointer;">
                    click to select Json file
                </div>
                <input type="file" id="storedProceduresFileInputJson" accept=".json" style="display: none;" data-bind="event: { change: handleStoredProceduresFileSelect }">
                <div data-bind="visible: fileName">
                    <p>Selected Stored Procedures File: <span data-bind="text: fileName"></span></p>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                <button type="button" class="btn btn-primary" data-bind="click: uploadStoredProceduresFile">Upload</button>
            </div>
        </div>
    </div>
</div>
<div class="modal" id="searchModal" tabindex="-1" aria-hidden="true" data-bind="with: $root">
    <div class="modal-dialog modal-xl modal-dialog-scrollable">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title">Bulk Manage Reports Access and Export</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
                <div class="d-flex gap-2 mb-4 align-items-center">
                    <input type="text" class="form-control" placeholder="Search Reports"
                           data-bind="value: searchQuery, valueUpdate: 'input'">
                    <button class="btn btn-sm btn-outline-primary flex-shrink-0" title="Select all Filtered"
                            data-bind="click: selectAllFiltered">
                        Select All
                    </button>
                    <button class="btn btn-sm btn-outline-secondary flex-shrink-0" title="Deselect all Filtered"
                            data-bind="click: deselectAllFiltered">
                        Deselect All
                    </button>
                </div>
                <div data-bind="foreach: filteredReportsAndFolders">
                    <div class="card mb-3">
                        <div class="card-header">
                            <div class="d-flex fw-bold">
                                <div class="w-50 flex-grow-1">
                                    <input type="checkbox" data-bind="checked: allReportsSelected">
                                    <span data-bind="text: folder"></span>
                                </div>
                                <div class="w-25">View</div>
                                <div class="w-25">Manage</div>
                                <div class="w-25">Delete</div>
                                <div class="w-25">Client ID</div>
                            </div>
                        </div>
                        <!-- Reports List -->
                        <ul class="list-group list-group-flush" data-bind="foreach: reports">
                            <li class="list-group-item">
                                <div class="d-flex align-items-center">
                                    <div class="w-50 flex-grow-1">
                                        <input type="checkbox" data-bind="checked: isSelected">
                                        <span data-bind="text: reportName"></span>
                                    </div>
                                    <div class="w-25">
                                        <span class="badge text-bg-info text-white" data-bind="text: viewOnlyUserRole ? viewOnlyUserRole: 'Any User'"></span>
                                    </div>
                                    <div class="w-25">
                                        <span class="badge text-bg-info text-white" data-bind="text: userRole ? userRole : 'Any User'"></span>
                                    </div>
                                    <div class="w-25">
                                        <span class="badge text-bg-info text-white" data-bind="text: deleteOnlyUserRole ? deleteOnlyUserRole : 'Any User'"></span>
                                    </div>
                                    <div class="w-25">
                                        <span class="badge text-bg-info text-white" data-bind="text: clientId ? clientId : 'Any User'"></span>
                                    </div>
                                </div>
                            </li>
                        </ul>
                        <div class="p-2 text-muted" data-bind="visible: reports.length === 0">
                            No matching reports found
                        </div>
                    </div>
                </div>
            </div>
            <div class="modal-footer">
                <button class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                <button class="btn btn-success" data-bind="click: exportFoldersReportJson">Export Selected</button>
                <button class="btn btn-primary" data-bind="click: $root.openApplySecurityModal, enable: $root.anyReportSelected">Apply Security to All Selected</button>
                <button class="btn btn-primary" data-bind="click: $root.deleteSelectedItems, enable: $root.anyReportSelected">Delete All Selected</button>
            </div>
        </div>
    </div>
</div>
<div class="modal" id="applySecurityModal" tabindex="-1" aria-hidden="true">
    <div class="modal-dialog modal-lg" data-bind="if: $root.anyReportSelected">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title">Apply Security to All Selected</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
                <div data-bind="template: { name: 'manage-access-template', data: $root.manageAccess }"></div>
            </div>
            <div class="modal-footer">
                <button class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                <button class="btn btn-primary" data-bind="click: $root.applySecurityToAll">Apply to All</button>
            </div>
        </div>
    </div>
</div>
<!-- Import Json File Modal -->
<div class="modal" id="uploadFileModal" tabindex="-1" aria-labelledby="uploadFileModalLabel" aria-hidden="true">
    <div class="modal-dialog">
        <div class="modal-content" data-bind="with: ManageJsonFile">
            <div class="modal-header">
                <h5 class="modal-title" id="uploadFileModalLabel">Import previously Exported Reports</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">

                <div class="alert alert-info small">
                    <strong>Instructions:</strong><br />
                    • Select a <code>.json</code> file previously exported from Dotnet Report.<br />
                    • The file may include multiple reports and their folders.<br />
                    • Any missing folders will be created automatically.<br />
                    • If a report with the same name already exists, you will be prompted to:
                    <em>Skip</em>, <em>Overwrite</em>, or <em>Make a Copy</em>.<br />
                    • Once uploaded, all imported reports will be available immediately.
                </div>

                <div id="dropzone" class="dropzone"
                     data-bind="event: {click: triggerFileInput }"
                     style="border: 2px dashed #007bff; border-radius: 5px; padding: 30px; text-align: center; color: #007bff; cursor: pointer;">
                    Click here to select a JSON file
                </div>

                <input type="file" id="fileInputJson" accept=".json" style="display: none;"
                       data-bind="event: { change: handleFileSelect }">

                <div class="mt-3" data-bind="visible: fileName">
                    <p><strong>Selected File:</strong> <span data-bind="text: fileName"></span></p>
                </div>

            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
                <button type="button" class="btn btn-primary" data-bind="click: uploadFile">Upload</button>
            </div>
        </div>
    </div>
</div>

<div class="modal" id="setup-schedule-edit-modal" tabindex="-1" role="dialog">
    <div class="modal-dialog modal-lg" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title"><i class="fa fa-pencil"></i> Edit Schedule: <span data-bind="text: scheduleEditRow() ? scheduleEditRow().name : ''"></span></h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body" data-bind="with: scheduleEditor">
                <div data-bind="template: 'report-schedule'"></div>
                <div class="small text-muted mt-2" data-bind="with: $root.scheduleEditRow">
                    <i class="fa fa-filter"></i> Filters: <span data-bind="text: item.FilterDisplay || 'Report default filters'"></span>
                    (change filters from the <span data-bind="text: isDashboard ? 'dashboard' : 'report'"></span>)
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn btn-primary" data-bind="click: saveScheduleEdit">Save</button>
            </div>
        </div>
    </div>
</div>

<div class="modal" id="sentHistoryModal" tabindex="-1" role="dialog">
    <div class="modal-dialog modal-xl modal-dialog-scrollable" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title"><i class="fa fa-history"></i> Schedule Send History</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <div class="row g-2 align-items-end mb-3 border-bottom pb-2">
                    <div class="col-sm-2">
                        <label class="form-label small mb-0">From</label>
                        <input type="date" class="form-control form-control-sm" data-bind="value: sentHistoryStartDate" />
                    </div>
                    <div class="col-sm-2">
                        <label class="form-label small mb-0">To</label>
                        <input type="date" class="form-control form-control-sm" data-bind="value: sentHistoryEndDate" />
                    </div>
                    <div class="col-sm-3">
                        <label class="form-label small mb-0">Report ID or Name</label>
                        <input type="text" class="form-control form-control-sm" placeholder="e.g. 1234 or Sales Summary" data-bind="textInput: sentHistoryReport, event: { keyup: function(d, e) { if (e.keyCode === 13 && !sentHistoryLoading()) loadSentHistory(1); return true; } }" />
                    </div>
                    <div class="col-sm-2">
                        <label class="form-label small mb-0">Result</label>
                        <select class="form-select form-select-sm" data-bind="value: sentHistoryResult, event: { change: function() { if (sentHistorySearched() && !sentHistoryLoading()) loadSentHistory(1); return true; } }">
                            <option value="">All</option>
                            <option value="Sent">Sent</option>
                            <option value="Error">Error</option>
                            <option value="Triggered">Triggered</option>
                        </select>
                    </div>
                    <div class="col-sm-auto">
                        <button class="btn btn-sm btn-primary" data-bind="click: function() { loadSentHistory(1); }, enable: !sentHistoryLoading()">Search</button>
                        <button class="btn btn-sm btn-secondary" data-bind="click: clearSentHistory, enable: !sentHistoryLoading()">Clear</button>
                    </div>
                </div>
                <div data-bind="visible: sentHistoryLoading() && sentHistory().length === 0" class="text-center py-3 text-muted">
                    <i class="fa fa-spinner fa-spin"></i> Loading...
                </div>
                <div data-bind="visible: !sentHistorySearched() && !sentHistoryLoading()" class="text-center py-3 text-muted">
                    <i class="fa fa-search"></i> Enter a date range and/or report, then click Search.
                </div>
                <div data-bind="visible: sentHistorySearched() && !sentHistoryLoading() && sentHistory().length === 0" class="text-center py-3 text-muted">
                    <i class="fa fa-inbox"></i> No history found for these filters.
                </div>
                <div data-bind="visible: sentHistory().length > 0">
                    <table class="table table-sm table-striped">
                        <thead>
                            <tr>
                                <th class="text-nowrap" data-bind="attr: { title: sentHistoryTimeZone }">When <span class="fa fa-info-circle text-muted small"></span></th>
                                <th>Type</th>
                                <th>ID</th>
                                <th>Name</th>
                                <th>Sent To</th>
                                <th>Format</th>
                                <th>Result</th>
                                <th>Message</th>
                            </tr>
                        </thead>
                        <tbody data-bind="foreach: sentHistory">
                            <tr>
                                <td class="text-nowrap"><small data-bind="text: createdDisplay, attr: { title: $parent.sentHistoryLocalTime() ? 'Server time: ' + created : created }"></small></td>
                                <td class="text-nowrap"><span class="badge bg-secondary" data-bind="text: itemType"></span></td>
                                <td class="text-nowrap" data-bind="text: itemId"></td>
                                <td class="text-nowrap text-truncate" style="max-width: 220px;" data-bind="text: itemName, attr: { title: itemName }"></td>
                                <td class="text-nowrap text-truncate" style="max-width: 220px;"><small data-bind="text: sentTo, attr: { title: sentTo }"></small></td>
                                <td class="text-nowrap" data-bind="text: format"></td>
                                <td class="text-nowrap">
                                    <span data-bind="css: isError ? 'badge bg-danger' : (result === 'Triggered' ? 'badge bg-info' : 'badge bg-success'), text: result"></span>
                                </td>
                                <td style="overflow-wrap: anywhere;"><small class="text-muted" data-bind="text: message"></small></td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
            <div class="modal-footer">
                <div class="me-auto d-flex flex-row align-items-center" data-bind="visible: sentHistory().length > 0, with: sentHistoryPager">
                    <div data-bind="template: 'pager-template', data: $data"></div>
                    <div class="text-muted small ms-2" data-bind="text: 'Total Records: ' + totalRecords()"></div>
                </div>
                <button type="button" class="btn btn-primary" data-bind="click: function() { loadSentHistory(sentHistoryPager.currentPage()); }, visible: sentHistorySearched(), enable: !sentHistoryLoading()">
                    <span class="fa fa-refresh"></span> Refresh
                </button>
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
            </div>
        </div>
    </div>
</div>



<div class="modal" id="email-query-modal" role="dialog" tabindex="-1" data-bind="with: emailQueries">
    <div class="modal-dialog modal-lg" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title" data-bind="text: current().id() > 0 ? 'Edit Email List' : 'Add Email List'"></h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body needs-validation" data-bind="with: current">
                <div class="mb-3 form-group">
                    <label class="form-label">Name</label>
                    <input type="text" class="form-control" name="emailQueryName" data-bind="textInput: name" placeholder="e.g. Site Managers" required />
                    <div class="invalid-feedback">Name is required.</div>
                </div>
                <div class="mb-3">
                    <label class="form-label">Description</label>
                    <input type="text" class="form-control" data-bind="value: description" placeholder="Optional" />
                </div>
                <div class="mb-3">
                    <label class="form-label">Client Id</label>
                    <input type="text" class="form-control" data-bind="value: clientId" placeholder="Leave blank to make this available to all clients" />
                </div>
                <div class="mb-2 form-group">
                    <label class="form-label">SQL Query</label>
                    <textarea class="form-control" rows="8" style="font-family: monospace;" name="emailQuerySql" data-bind="textInput: sqlQuery" placeholder="SELECT Email FROM Users WHERE IsActive = 1" required></textarea>
                    <div class="invalid-feedback">SQL Query is required.</div>
                    <div class="form-text">Read only SELECT returning one row per email, with an <code>Email</code> column.</div>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-light btn-sm me-auto" data-bind="click: previewCurrentQuery"
                        title="Run the query above and show the emails it returns">
                    <i class="fa fa-search"></i> Preview Emails
                </button>
                <button type="button" class="btn btn-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn btn-primary btn-sm" data-bind="click: saveQuery">Save</button>
            </div>
        </div>
    </div>
</div>

</asp:Content>