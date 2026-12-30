<%@ Page Title="" Language="C#" MasterPageFile="~/DotNetReport/ReportLayout.Master" AutoEventWireup="true" CodeBehind="Dashboard.aspx.cs" Inherits="ReportBuilder.WebForms.DotNetReport.Dashboard" %>
<asp:Content ID="Content1" ContentPlaceHolderID="head" runat="server">
<link rel="stylesheet" href="../Scripts/gridstack/gridstack.min.css" />
<style type="text/css">
    .report-chart {
        min-height: auto !important;
    }
    #dashboard-tabs .tab-hover-icon { visibility: hidden; width: 0; }
    #dashboard-tabs > li:hover .tab-hover-icon { visibility: visible; width: auto; }
    #dashboard-tabs .drop-highlight { border: 2px dashed #dee2e6; border-radius: .25rem .25rem 0 0; background: #f8f9fa; min-width: 80px; min-height: 36px; }

        #dash-live-preview { max-height: calc(100vh - 240px); overflow-y: auto; }
        #dash-live-preview .dash-preview-body { flex: 1 1 auto; min-height: 0; overflow: auto; }
        #dash-live-preview .dash-preview-holder { position: relative; overflow: hidden; }
        #dash-live-preview .report-chart { min-height: 180px; }

    .expanded {
        position: fixed !important;
        padding: 0 !important;
        margin: 0 !important;
        top: 0 !important;
        left: 0 !important;
        width: 100% !important;
        height: 100% !important;
        z-index: 1050 !important;
    }
</style>
</asp:Content>
<asp:Content ID="Content3" ContentPlaceHolderID="scripts" runat="server">
    <script src="../Scripts/gridstack/gridstack-all.js"></script>
    <script type="text/javascript">
        $(document).ready(function () {
            if ($.blockUI) {
                $.blockUI({ baseZ: 500 });
            }
            var reports = [];
            var dashboards = [];
            var queryParams = Object.fromEntries((new URLSearchParams(window.location.search)).entries());
            var adminMode = false;
            if (localStorage) adminMode = localStorage.getItem('reportAdminMode') || false;

            var svc = "/DotNetReport/ReportService.asmx/";

            ajaxcall({ url: svc + 'GetDashboards', data: { adminMode: adminMode } }).done(function (dashboardData) {
                if (dashboardData.d) { dashboardData = dashboardData.d; }
                if (dashboardData && dashboardData.noAccount === true) {
                    $("#noaccountModal").modal('show');
                    return;
                }

                _.forEach(dashboardData, function (d) {
                    dashboards.push({ id: d.Id, name: d.Name, description: d.Description, selectedReports: d.SelectedReports, schedule: d.Schedule, userId: d.UserId, userRoles: d.UserRoles, viewOnlyUserId: d.ViewOnlyUserId, viewOnlyUserRoles: d.ViewOnlyUserRoles, clientId: d.ClientId, canManage: d.CanManage, displayOrder: d.DisplayOrder });
                });

                var dashboardId = parseInt(queryParams.id || 0);
                if (!dashboardId && dashboards.length > 0) { dashboardId = dashboards[0].id; }

                ajaxcall({ url: svc + 'GetUsersAndRoles' }).done(function (data) {
                    if (data.d) { data = data.d; }
                    showUsersAccessLink(data);

                    var vm = new dashboardViewModel({
                        runReportUrl: "/DotNetReport/Index.aspx",
                        execReportUrl: svc + "RunReport",
                        runLinkReportUrl: svc + "RunReportLink",
                        lookupListUrl: svc + "GetLookupList",
                        reportWizard: $("#filter-panel"),
                        apiUrl: svc + "CallReportApi",
                        runReportApiUrl: svc + "RunReportApi",
                        getSchemaFromSql: svc + "GetSchemaFromSql",
                        reportMode: "execute",
                        reportWizard: $("#modal-reportbuilder"),
                        linkModal: $("#linkModal"),
                        fieldOptionsModal: $("#fieldOptionsModal"),
                        dashboards: dashboards,
                        userSettings: data,
                        users: data.users,
                        userRoles: data.userRoles,
                        currentUserId: data.currentUserId,
                        allowAdmin: data.allowAdminMode,
                        dataFilters: data.dataFilters,
                        dashboardId: dashboardId,
                        runExportUrl: svc,
                        printReportUrl: window.location.protocol + "//" + window.location.host + "/DotNetReport/ReportPrint.aspx",
                        getTimeZonesUrl: svc + "GetAllTimezones",
                        getDashbordsUrl: svc + 'GetDashboards',
                        loadSavedDashbordUrl: svc + 'LoadSavedDashboard',
                        previewEmailListUrl: svc+ 'PreviewEmailList'
                    });
                    vm.init().done(function () {
                        vm.loadDashboard(dashboardId).done(function() {
                            if ($.unblockUI) {
                                $.unblockUI();
                            }
                            ko.applyBindings(vm);
                            setTimeout(() => {
                                vm.gridResponsive();
                                // lay the grid out while invisible, so widgets don't flash in page flow before they're placed
                                const $grid = $('.grid-stack:not(.dash-preview-grid)').css('visibility', 'hidden').show();
                                const grid = GridStack.init({
                                    cellHeight: 60,
                                    margin: 10,
                                    resizable: {
                                        handles: 'se, sw, ne, nw, n, e, s, w'
                                    },
                                    oneColumnSize: 768
                                }, '.grid-stack:not(.dash-preview-grid)');
                                setTimeout(() => $grid.css('visibility', ''), 0);

                                grid.on('change', function (event, items) {
                                    if (!vm.arrangeDashboard()) return;
                                    items.forEach(function (x) {
                                        const el = x.el;
                                        const type = el.getAttribute("data-type");
                                        x.type = type;
                                        vm.updatePosition(x);
                                    });
                                });

                                grid.on('resizestop', function (event, el) {
                                    const e = el.querySelector('.report-chart');
                                    if (e) {
                                    vm.drawChart();
                                    }
                                });

                                setTimeout(() => {
                                    vm.drawChart();
                                    grid.enableMove(false);
                                    grid.enableResize(false);
                                    vm.gridResponsive();
                                }, 1000);
                            }, 10);

                        });

                        window.addEventListener('resize', function () {
                            vm.gridResponsive();
                            vm.drawChart();
                        });
                    });
                });

            });
        });
    </script>
    
</asp:Content>
<asp:Content ID="Content2" ContentPlaceHolderID="body" runat="server">

<div data-bind="template: {name: 'admin-mode-template'}, visible: allowAdmin" style="display: none;"></div>

<nav class="navbar navbar-expand-lg navbar-light bg-light" style="display:none; position:relative; z-index:1030;" data-bind="visible: currentDashboard">
    <div class="container-fluid p-0">
        <ul class="nav nav-tabs me-auto" id="dashboard-tabs" data-bind="sortable: { data: dashboards, options: { cursor: 'move', placeholder: 'drop-highlight', axis: 'x' }, strategyMove: true, afterMove: function(arg) { saveDashboardOrder(); } }">
            <li class="nav-item nav-link d-flex align-items-center gap-1" style="cursor:pointer;" data-bind="attr: {'data-dashboard-id': id}, css: { 'active': $parent.currentDashboard().id === id }, click: function() { $parent.selectDashboard(id); }">                
                <div class="dropdown tab-hover-icon" data-bind="visible: canManage || $parent.adminMode()">
                    <button type="button" class="btn btn-link btn-sm p-0 text-muted" data-bs-toggle="dropdown" data-bind="click: function(){}, clickBubble: false"><span class="fa fa-ellipsis-v"></span></button>
                    <ul class="dropdown-menu small">
                        <li><a href="#" class="dropdown-item" data-bind="click: function(){ $parent.editDashboardTab($data); }"><span class="fa fa-pencil"></span> Edit</a></li>
                        <li><a href="#" class="dropdown-item" data-bind="click: function(){ $parent.openDashboardScheduleModal(); }"><span class="fa fa-hourglass"></span> Schedule</a></li>
                        <li><a href="#" class="dropdown-item" data-bind="click: function(){ $parent.RefreshAllReports(); }"><span class="fa fa-refresh"></span> Refresh</a></li>
                    </ul>
                </div>
                <span data-bind="text: name"></span>
            </li>
        </ul>
        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#dashboardNavbar" aria-controls="dashboardNavbar" aria-expanded="false" aria-label="Toggle navigation">
            <span class="navbar-toggler-icon"></span>
        </button>
        <div class="collapse navbar-collapse" id="dashboardNavbar">
            <div class="d-flex align-items-center gap-2 ms-auto">
                    <div class="btn-group btn-group-sm" role="group" data-bind="visible: hasDashboard()">
                        <button class="btn btn-light" data-bind="click: zoomOutDashboard" data-bs-toggle="tooltip" title="Zoom Out">
                            <i class="fa fa-search-minus"></i>
                        </button>
                        <button class="btn btn-light" data-bind="click: resetZoomDashboard" data-bs-toggle="tooltip" title="Reset Zoom">
                            <i class="fa fa-compress"></i>
                        </button>
                        <button class="btn btn-light" data-bind="click: zoomInDashboard" data-bs-toggle="tooltip" title="Zoom In">
                            <i class="fa fa-search-plus"></i>
                        </button>
                    </div>
                    <div class="dropdown">
                        <button class="btn btn-light btn-sm dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false">
                            <i class="fa fa-pencil-square"></i>
                            <span>Manage</span>
                        </button>
                        <ul class="dropdown-menu dropdown-menu-end small">
                            <li data-bind="visible: CanCreateDashboards() || adminMode()">
                                <button class="dropdown-item" data-bs-toggle="modal" data-bs-target="#add-dashboard-modal" data-bind="click: newDashboard">
                                    <i class="fa fa-dashboard"></i>
                                    <span>New Dashboard</span>
                                </button>
                            </li>
                            <li data-bind="visible: hasDashboard() && (currentDashboard().canManage || adminMode())">
                                <button class="dropdown-item" data-bs-toggle="modal" data-bs-target="#add-dashboard-modal" data-bind="click: editDashboard">
                                    <i class="fa fa-pencil"></i>
                                    <span>Edit Dashboard</span>
                                </button>
                            </li>
                            <li data-bind="visible: hasDashboard() && (currentDashboard().canManage || adminMode()) && (CanSaveReports() || adminMode())">
                                <a href="#" class="dropdown-item" data-bind="click: function() { newReport() }" title="Create a new report and add it to the Dashboard">
                                    <span class="fa fa-plus"></span> Add New Report
                                </a>
                            </li>
                            <li data-bind="visible: hasDashboard()">
                                <button class="dropdown-item" data-bind="click: RefreshAllReports">
                                    <i class="fa fa-refresh"></i>
                                    <span>Refresh</span>
                                </button>
                            </li>
                            <li data-bind="visible: hasDashboard()">
                                <button class="dropdown-item" data-bind="click: resetChartSizes" title="Reset any charts you resized so they fit their widget again">
                                    <i class="fa fa-arrows-alt"></i>
                                    <span>Autofit Chart Sizes</span>
                                </button>
                            </li>
                            <li data-bind="visible: hasDashboard() && (currentDashboard().canManage || adminMode())"><hr class="dropdown-divider"></li>
                            <li data-bind="visible: hasDashboard() && (currentDashboard().canManage || adminMode())">
                                <button class="dropdown-item" data-bind="click: addLineSeparator">
                                    <i class="fa fa-minus"></i>
                                    <span>Add Line Separator</span>
                                </button>
                            </li>
                            <li data-bind="visible: hasDashboard() && (currentDashboard().canManage || adminMode())">
                                <button class="dropdown-item" data-bind="click: openAddTextModal">
                                    <i class="fa fa-font"></i>
                                    <span>Add Text</span>
                                </button>
                            </li>
                            <li data-bind="visible: hasDashboard()">
                                <button class="dropdown-item" data-bind="click: openDashboardScheduleModal">
                                    <i class="fa fa-hourglass"></i>
                                    <span>Schedule</span>
                                </button>
                            </li>                            
                            <li data-bind="visible: hasDashboard() && canManageAccess()">
                                <button class="dropdown-item" data-bind="click: openDashboardAccessModal">
                                    <i class="fa fa-key"></i>
                                    <span>Manage Access</span>
                                </button>
                            </li>
                        </ul>
                    </div>
                    <div class="dropdown" data-bind="visible: hasDashboard()">
                        <button class="btn btn-light btn-sm dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false">
                            <i class="fa fa-download"></i>
                            <span>Export</span>
                        </button>
                        <ul class="dropdown-menu dropdown-menu-end small">
                            <li><a class="dropdown-item" href="#" data-bind="click: function() { return appSettings.showPageSize ? ExportAllPdfReportsWithPageOption() : ExportAllPdfReports('',''); }, hidden: appSettings.useAltPdf"><i class="fa fa-file-pdf-o"></i> Pdf</a></li>
                            <li><a class="dropdown-item" href="#" data-bind="click: function() { return appSettings.showPageSize ? ExportAllPdfAltReportsWithPageOption() : ExportAllPdfAltReports('',''); }, visible: appSettings.useAltPdf"><i class="fa fa-file-pdf-o"></i> Pdf</a></li>
                            <li data-bind="visible: canDrilldown"><a class="dropdown-item" href="#" data-bind="click: function() { return appSettings.showPageSize ? ExportAllExpendedPdfAltReportsWithPageOption() : ExportAllExpendedPdfAltReports('',''); }, visible: appSettings.useAltPdf"><i class="fa fa-file-pdf-o"></i> Pdf (Expanded)</a></li>
                            <li><a class="dropdown-item" href="#" data-bind="click: ExportAllExcelReports"><i class="fa fa-file-excel-o"></i> Excel</a></li>
                            <li data-bind="visible: canDrilldown"><a class="dropdown-item" href="#" data-bind="click: ExportAllExcelExpandedReports"><i class="fa fa-file-excel-o"></i> Excel (Expanded)</a></li>
                            <li><a class="dropdown-item" href="#" data-bind="click: function() { return appSettings.showPageSize ? ExportAllWordReportsWithPageOption() : ExportAllWordReports('','');}"><i class="fa fa-file-word-o"></i> Word</a></li>
                            <li><a class="dropdown-item" href="#" data-bind="click: PrintDashboard"><i class="fa fa-print"></i> Print</a></li>
                        </ul>
                    </div>
                    <div data-bind="if: hasDashboard() && (currentDashboard().canManage || adminMode())">
                        <div class="btn btn-light btn-sm d-flex align-items-center gap-2">
                            <div class="form-check form-switch m-0">
                                <input class="form-check-input" id="arrange-mode" type="checkbox" data-bind="checked: arrangeDashboard">
                            </div>
                            <span>Arrange</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
</nav>

<div class="d-flex justify-content-between">
    <div class="row" style="display: none" data-bind="visible: currentDashboard">
        <div data-bind="with: currentDashboard">
            <p class="mb-1" data-bind="text: description"></p>
        </div>
    </div>
</div>

<div class="dr-dash-filters">
    <div data-bind="template: {name: 'fly-filter-template'}"></div>
</div>

<div class="centered" style="display: none;" data-bind="visible: dashboards().length == 0 && (CanCreateDashboards() || adminMode())">
    No Dashboards yet. Click below to Start<br />
    <button class="btn btn-lg btn-primary" data-bs-toggle="modal" data-bs-target="#add-dashboard-modal" data-bind="click: newDashboard"><i class="fa fa-dashboard"></i> Create a New Dashboard</button>
</div>
<div class="centered text-muted" style="display: none;" data-bind="visible: dashboards().length == 0 && !(CanCreateDashboards() || adminMode())">
    <i class="fa fa-dashboard fa-2x"></i><br />
    No Dashboards are available to you yet.
</div>

<script type="text/html" id="dash-report-chooser">
<div class="mb-3 card card-body">
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
        <h6 class="mb-0 me-auto"><i class="fa fa-paperclip"></i> Choose Reports for the Dashboard
            <span class="badge bg-secondary ms-1" data-bind="text: $parent.selectedReportCount(), attr: { title: $parent.selectedReportCount() + ' selected' }, visible: $parent.selectedReportCount() > 0"></span>
        </h6>
        <div class="input-group input-group-sm" style="max-width: 360px;">
            <span class="input-group-text"><i class="fa fa-search"></i></span>
            <input type="text" class="form-control" placeholder="Search Report by Name or Description..." data-bind="textInput: $parent.searchReports" />
            <button class="btn btn-outline-secondary" type="button" title="Clear" data-bind="visible: $parent.searchReports(), click: function() { $parent.searchReports(''); }"><i class="fa fa-times"></i></button>
        </div>
    </div>

    <div data-bind="if: $parent.searchReports() && $parent.reportsInSearch().length==0">
        <div class="card card-body">
            No reports found matching your search.
        </div>
    </div>
    <div data-bind="if: $parent.searchReports() &&  $parent.reportsInSearch().length>0">
        <ul class="list-group" data-bind="foreach: $parent.reportsInSearch">
            <li class="list-group-item">
                <div class="checkbox">
                    <label class="list-group-item-heading">
                        <input type="checkbox" data-bind="checked: selected">
                        <span class="fa" data-bind="css: reportTypeIcon(reportType)" style="font-size: 14pt; color: #808080"></span>
                        <span data-bind="highlightedText: { text: reportName, highlight: $parent.searchReports, css: 'highlight' }"></span>
                    </label>
                </div>
                <p class="list-group-item-text small" data-bind="text: reportDescription"></p>
            </li>
        </ul>
    </div>

    <!-- ko if: $parent.aiDraftWidgets().length > 0 -->
    <div class="list-group mb-3">
        <div class="list-group-item bg-light small">
            <i class="fa fa-magic text-primary"></i> <b>New widgets from AI Assist</b>
            <span class="text-muted">- saved as reports when you save the dashboard</span>
        </div>
        <!-- ko foreach: $parent.aiDraftWidgets -->
        <div class="list-group-item">
            <div class="form-check">
                <input class="form-check-input" type="checkbox" data-bind="checked: selected, attr: { id: 'draft-check-' + key }">
                <label class="form-check-label" data-bind="attr: { for: 'draft-check-' + key }">
                    <i class="fa" data-bind="css: icon" style="font-size: 14pt; color: #808080"></i>
                    <span data-bind="text: name"></span>
                </label>
            </div>
            <small class="text-muted" data-bind="text: description"></small>
        </div>
        <!-- /ko -->
    </div>
    <!-- /ko -->

    <div data-bind="if: !$parent.searchReports()" class="list-group mb-3">
        <div data-bind="foreach: $parent.reportsAndFolders">
            <div class="list-group-item">
                <a role="button" class="d-flex justify-content-between align-items-center text-body" data-bs-toggle="collapse" data-bind="attr: {href: '#folder-' + folderId }" style="text-decoration: none; font-weight: normal;">
                    <div class="d-flex align-items-center" data-bind="style: { paddingLeft: (depth * 20) + 'px' }">
                        <i class="fa fa-folder me-2 text-secondary"></i>
                        <span class="text-nowrap" data-bind="text: folder"></span>
                        <span class="text-muted small ms-2 text-truncate" style="max-width: 260px;" data-bind="visible: depth > 0, text: folderPath, attr: { title: folderPath }"></span>
                        <span class="badge rounded-pill bg-primary ms-2" data-bind="text: _.filter(reports, function(r) { return r.selected(); }).length, visible: _.some(reports, function(r) { return r.selected(); })"></span>
                        <span class="text-muted small ms-2" data-bind="text: reports.length + (reports.length == 1 ? ' report' : ' reports')"></span>
                    </div>
                    <i class="fa fa-chevron-down text-muted small"></i>
                </a>
                <div class="collapse mt-2" data-bind="attr: {id: 'folder-' + folderId }">
                    <ul class="list-group list-group-flush" data-bind="foreach: reports">
                        <li class="list-group-item">
                            <div class="form-check">
                                <input class="form-check-input" type="checkbox" data-bind="checked: selected">
                                <label class="form-check-label">
                                    <i class="fa" data-bind="css: reportTypeIcon(reportType)" style="font-size: 14pt; color: #808080"></i>
                                    <span data-bind="text: reportName"></span>
                                </label>
                            </div>
                            <small class="text-muted" data-bind="text: reportDescription"></small>
                        </li>
                    </ul>
                </div>
            </div>
        </div>
    </div>

</div>
</script>

<script type="text/html" id="dash-ai-panel">
    <div class="card mb-2 ai-assistant-panel" data-bind="visible: aiAssistantEnabled()" style="display:none; font-size: 12px;">
        <div class="card-header p-2 d-flex align-items-center bg-primary text-white">
            <i class="fa fa-magic me-1"></i> AI Dashboard Builder
            <span class="badge bg-light text-primary ms-1" data-bind="visible: aiDashboardApplied()" style="font-size:9px;">Modified</span>
            <button class="btn btn-sm btn-link text-white ms-auto p-0" data-bind="click: clearAiAssistant" title="Clear conversation"><i class="fa fa-trash"></i></button>
        </div>
        <div class="card-body p-0">
            <div class="dash-ai-messages" data-bind="foreach: aiAssistantMessages" style="max-height: 300px; overflow-y: auto; padding: 8px;">
                <div class="mb-2" data-bind="css: { 'text-end': role === 'user', 'text-start': role !== 'user' }">
                    <div class="ai-msg-bubble d-inline-block p-2 rounded-3" style="max-width: 90%; white-space: pre-wrap; font-size: 12px;"
                         data-bind="text: content, css: role === 'user' ? 'bg-primary text-white' : 'bg-light border'"></div>
                </div>
            </div>
            <div class="text-center p-2" data-bind="visible: aiAssistantLoading()">
                <div class="d-flex align-items-center justify-content-center gap-2">
                    <i class="fa fa-spinner fa-spin text-primary"></i>
                    <span class="small text-muted" data-bind="text: aiStatus() || 'Building your dashboard...'"></span>
                </div>
            </div>
            <div class="p-2" data-bind="visible: aiAssistantMessages().length === 0 && !aiAssistantLoading()">
                <div class="small text-muted mb-2">
                    <i class="fa fa-magic text-primary"></i> Tell me what dashboard to build. I'll pick from your saved reports and create the widgets that are missing. Or try:
                </div>
                <div class="d-flex flex-wrap gap-1" data-bind="foreach: aiQuickPrompts">
                    <button class="btn btn-sm btn-outline-secondary" data-bind="click: $parent.runAiPrompt, attr: { title: prompt }">
                        <i class="fa" data-bind="css: icon"></i> <span data-bind="text: label"></span>
                    </button>
                </div>
            </div>
            <div class="d-flex align-items-center p-2 border-top">
                <input type="text" class="form-control form-control-sm me-1"
                       placeholder="Describe the dashboard you want..."
                       data-bind="value: aiAssistantInput, valueUpdate: 'afterkeydown',
                                  event: { keypress: function(d,e){ if(e.keyCode===13){ sendAiAssistantMessage(); return false; } return true; } },
                                  attr: { disabled: aiAssistantLoading() }">
                <button class="btn btn-sm btn-primary" data-bind="click: sendAiAssistantMessage, enable: aiAssistantInput() && !aiAssistantLoading()">
                    <i class="fa fa-paper-plane"></i>
                </button>
            </div>
            <div class="p-2 border-top" data-bind="visible: aiDashboardApplied() && !aiAssistantLoading() && aiAssistantMessages().length > 0" style="display:none;">
                <div class="small text-muted mb-1"><i class="fa fa-comments-o"></i> Follow-up:</div>
                <div class="d-flex flex-wrap gap-1" data-bind="foreach: aiFollowUpPrompts">
                    <button class="btn btn-sm btn-outline-primary" data-bind="click: $parent.runAiPrompt, text: label, attr: { title: prompt }"></button>
                </div>
            </div>
        </div>
    </div>
</script>

<div class="modal modal-fullscreen" id="add-dashboard-modal" tabindex="-1" aria-labelledby="add-dashboard-modal-label" aria-hidden="true">
    <div class="modal-dialog" role="document">
        <div class="modal-content" data-bind="with: dashboard">
            <div class="modal-header">
                <h4 class="modal-title" id="add-dashboard-modal-label"><span data-bind="text: Id() ? 'Edit' : 'Add'"></span> Dashboard</h4>
                <button type="button" class="btn-close" data-bs-dismiss="modal" data-bind="click: $root.onModalCloseClicked" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <div class="row">
                <div class="col-md-4">
                <div class="d-flex align-items-center flex-wrap gap-3 mb-2">
                    <div class="form-check form-switch mb-0">
                        <input class="form-check-input" type="checkbox" role="switch" id="dashLivePreviewSwitch" data-bind="checked: $parent.dashLivePreview">
                        <label class="form-check-label fw-semibold" for="dashLivePreviewSwitch"><i class="fa fa-bolt text-warning"></i> Live Preview</label>
                    </div>
                    <div class="form-check form-switch mb-0" data-bind="visible: $parent.hasAiConfigured()">
                        <input class="form-check-input" type="checkbox" role="switch" id="dashAiAssistSwitch" data-bind="checked: $parent.aiAssistantEnabled">
                        <label class="form-check-label small" for="dashAiAssistSwitch">
                            <i class="fa fa-magic text-primary"></i> AI Assist <span style="vertical-align: middle;" title="This feature is still in initial release and might not always be accurate. You can turn it off from settings"><i class="fa fa-info-circle"></i></span>
                        </label>
                    </div>
                </div>
                <div data-bind="template: { name: 'dash-ai-panel', data: $parent }"></div>
                <div class="mb-3 card card-body">
                    <div class="mb-3">
                        <label class="form-label h6" for="add-dash-name"><i class="fa fa-dashboard"></i> Dashboard Name</label>
                        <input class="form-control" data-val="true" data-val-required="Dashboard Name is required." type="text" data-bind="value: Name" placeholder="e.g. Sales, Accounting" id="add-dash-name" required />
                    </div>
                    <div>
                        <label class="form-label h6"><i class="fa fa-info-circle"></i> Description</label>
                        <textarea class="form-control" rows="4" data-bind="value: Description" placeholder="Additional details (optional)"></textarea>
                    </div>
                </div>
                <div data-bind="visible:!$parent.appSettings.showScheduling" class="card card-body mb-3">
                    <h5><i class="fa fa-hourglass"></i>&nbsp;Choose Schedule</h5>
                    <div data-bind="template: {name: 'report-schedule'}"></div>
                </div>
                <!-- ko if: $parent.dashLivePreview -->
                <div data-bind="template: { name: 'dash-report-chooser' }"></div>
                <div data-bind="visible: $parent.adminMode" class="card card-body mb-3">
                    <div data-bind="template: {name: 'manage-access-template', data: manageAccess}"></div>
                </div>
                <!-- /ko -->
                </div>
                <div class="col-md-8">
                <!-- ko ifnot: $parent.dashLivePreview -->
                <div data-bind="template: { name: 'dash-report-chooser' }"></div>
                <!-- /ko -->
                <!-- ko if: $parent.dashLivePreview -->
                <div class="card mb-3">
                    <div class="card-header py-2 d-flex align-items-center justify-content-between bg-light">
                        <span><i class="fa fa-desktop"></i> Live Preview</span>
                        <span class="text-muted small" data-bind="text: Name"></span>
                    </div>
                    <div class="card-body" id="dash-live-preview" data-chart-scope="true">
                        <div class="text-muted small" data-bind="visible: $parent.previewWidgets().length === 0">Choose reports, or ask AI Assist to build the dashboard, to see it here.</div>
                        <div class="small text-muted mb-2" data-bind="visible: $parent.previewWidgets().length > 0"><i class="fa fa-arrows"></i> Drag and resize to arrange. The layout is saved when you save the dashboard.</div>
                        <div class="dash-preview-holder">
                        <div class="grid-stack dash-preview-grid" data-bind="foreach: $parent.previewWidgets">
                            <div class="grid-stack-item" data-bind="attr: { 'gs-x': previewPos().x, 'gs-y': previewPos().y, 'gs-w': previewPos().w, 'gs-h': previewPos().h, 'data-preview-id': previewKey }">
                                <div class="grid-stack-item-content card d-flex flex-column">
                                    <div class="card-header py-1 small fw-semibold" data-bind="text: ReportName"></div>
                                    <div class="card-body p-2 small dash-preview-body">
                                        <div data-bind="with: ReportResult">
                                            <div data-bind="visible: !ReportData() && !($parent.matrixReady && $parent.matrixReady())"><div class="report-spinner"></div></div>
                                            <div data-bind="template: 'report-template', data: $data"></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        </div>
                    </div>
                </div>
                <!-- /ko -->
                <!-- ko ifnot: $parent.dashLivePreview -->
                <div data-bind="visible: $parent.adminMode" class="card card-body mb-3">
                    <div data-bind="template: {name: 'manage-access-template', data: manageAccess}"></div>
                </div>
                <!-- /ko -->
                </div>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-outline-danger me-auto" data-bind="click: $root.deleteDashboard, visible: Id"><i class="fa fa-trash"></i> Delete Dashboard</button>
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal" data-bind="click: $root.onModalCloseClicked">Cancel</button>
                <button type="button" class="btn btn-primary" data-bind="click: $root.saveDashboard"><i class="fa fa-save"></i> Save Dashboard</button>
            </div>
        </div>
    </div>
</div>

<div class="modal" id="manage-access-modal" tabindex="-1" role="dialog" aria-hidden="true">
    <div class="modal-dialog manage-access-dialog" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title"><i class="fa fa-key"></i> Manage Access <span class="text-muted ms-1" data-bind="text: currentDashboard() ? currentDashboard().name : ''"></span></h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body manage-access-body">
                <div data-bind="template: { name: 'manage-access-template', data: dashboard.manageAccess }"></div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn btn-primary" data-bind="click: saveDashboardAccess"><i class="fa fa-save"></i> Save Access</button>
            </div>
        </div>
    </div>
</div>


<div class="grid-stack" style="display: none;">
    <!-- ko foreach: dashboardItems -->
    <!-- ko if: type === 'report' -->
    <div class="grid-stack-item" data-bind="attr: {'gs-x': x, 'gs-y': y, 'gs-w': width, 'gs-h': height, 'gs-id': ReportID,'data-type':'report'}">
        <div class="card" data-bind="attr: {class: 'card ' + panelStyle + ' grid-stack-item-content'}, css: { expanded: isExpanded }, style: { border: widgetBorderCss(), 'box-shadow': noDashboardBorders() ? 'none' : '','background-color': $parent.getCardBackground($data) }" style="overflow-y: hidden;">
            <div class="padded-div flex-row" style="padding-bottom: 0; margin-bottom: 0;">
                <div class="pull-left">
                    <button type="button" class="btn" data-bs-toggle="dropdown" aria-haspopup="false" aria-expanded="false">
                        <span class="fa fa-ellipsis-v"></span>
                    </button>
                    <ul class="dropdown-menu small" style="z-index: 1001;">
                        <li data-bind="visible: FlyFilters().length > 0">
                            <a href="#" class="dropdown-item" data-bind="click: toggleFlyFilters">
                                <span class="fa fa-filter"></span> Filter
                            </a>
                        </li>
                        <li data-bind="visible: CanEdit()">
                            <a href="#" class="dropdown-item" data-bind="click: openReport">
                                <span class="fa fa-pencil"></span> Edit
                            </a>
                        </li>
                        <li class="dropdown dropdown-hover" data-bind="visible: ReportType()!='Single'">
                            <a href="#" class="dropdown-toggle dropdown-item">
                                <span class="fa fa-download"></span> Export
                            </a>
                            <ul class="dropdown-menu small">
                                <li>
                                    <a href="#" class="dropdown-item" data-bind="click: downloadExcel">
                                        <span class="fa fa-file-excel-o"></span> Excel
                                    </a>
                                </li>
                                <li data-bind="visible: canDrilldown">
                                    <a href="#" class="dropdown-item" data-bind="click: downloadExcelWithDrilldown">
                                        <span class="fa fa-file-excel-o"></span> Excel (Expanded)
                                    </a>
                                </li>
                                <li>
                                    <a href="#" class="dropdown-item" data-bind="click: $parent.appSettings.showPageSize ? function() { loadPdfModel() } : function() { $parent.appSettings.useAltPdf ? downloadPdfAlt('','') : downloadPdf('','') }">
                                        <span class="fa fa-file-pdf-o"></span> PDF
                                    </a>
                                </li>
                                <li data-bind="visible: canDrilldown && appSettings.useAltPdf && !hasPivotColumn() && ReportType() != 'Single'">
                                    <a href="#" class="dropdown-item" data-bind="click: $parent.appSettings.showPageSize ? function() { loadPdfModel() } : function() { $parent.appSettings.useAltPdf ? downloadPdfAlt('','',true) : downloadPdf(false,'','') }">
                                        <i class="fa fa-file-pdf-o"></i> Pdf (Expanded)
                                    </a>
                                </li>
                                <li>
                                    <a href="#" class="dropdown-item" data-bind="click: $parent.appSettings.showPageSize ? function() { loadWordModel()} : function() { downloadWord('',''); }">
                                        <span class="fa fa-file-word-o"></span> Word
                                    </a>
                                </li>
                            </ul>
                        </li>
                        <li data-bind="visible: ReportType()!='Single'">
                            <a class="dropdown-item" data-bind="attr: {href: '/DotNetReport/Index.aspx?linkedreport=true&noparent=true&reportId=' + ReportID() }" target="_blank">
                                <span class="fa fa-folder-open"></span> Open Report
                            </a>
                        </li>
                        <li data-bind="visible: CanEdit() && CanSaveReports()">
                            <a href="#" class="dropdown-item" data-bind="click: SaveWithoutRun">
                                <span class="fa fa-save"></span> Save
                            </a>
                        </li>
                        <li data-bind="visible: $parent.currentDashboard().canManage || $parent.adminMode()">
                            <a href="#" class="dropdown-item" data-bind="click: function() { $parent.removeReportFromDashboard(ReportID()); }">
                                <span class="fa fa-close"></span> Remove
                            </a>
                        </li>
                        <li>
                            <a href="#" class="dropdown-item" data-bind="click: function() { RefreshReport(ReportID()); }">
                                <span class="fa fa-refresh"></span> Refresh
                            </a>
                        </li>
                        <li>
                            <a href="#" class="dropdown-item" data-bs-toggle="modal" data-bs-target="#sqlModal" data-bind="visible: $parent.canViewSql, click: getCode">
                                <span class="fa fa-code"></span> Report Code
                            </a>
                        </li>
                    </ul>

                </div>

                <h2 class="pull-left" data-bind="text: ReportName"></h2>
                <a href="#" class="btn btn-link btn-sm pull-left" data-bind="visible: canGoBackToParent(), click: backToParentReport" title="Back to Parent Report">
                    <i class="fa fa-arrow-circle-left"></i> Back to Parent
                </a>
                <div class="pull-right">
                    <span data-bind="visible: isDirty" class="text-warning small" title="You have unsaved changes">
                        <i class="fa fa-exclamation-triangle"></i>
                    </span>
                    <a class="btn btn-link" data-bind="visible: CanEdit() && CanSaveReports() && isDirty(), click: SaveWithoutRun">
                        <span class="fa fa-save"></span>
                    </a>
                    <a class="btn btn-link" data-bind="visible:ReportType() != 'Single',click: toggleExpand"><span class="fa" data-bind="css: {'fa-expand': !isExpanded(), 'fa-minus': isExpanded() }, visible: ReportType() != 'Single' && !noDashboardBorders()"></span></a>
                </div>
                <div data-bind="visible: $parent.arrangeDashboard">
                    <div class="pull-right" data-bind="if: ReportType()!='Single' && ReportType()!='Html' && CanEdit()">
                        <div data-bind="template: 'chart-settings', data: $data"></div>
                    </div>
                    <div data-bind="if:ReportType() == 'Single' && CanEdit()">
                        <div data-bind="template: {name: 'kpi-settings', data: $data }"></div>
                    </div>
                </div>
            </div>
            <div class="card-body list-overflow-auto" style="padding-top: 0; margin-top: 0;">
                <p data-bind="html: ReportDescription, visible: ReportDescription"></p>
                <div data-bind="template: 'filter-details-summary'"></div>
                <div data-bind="template: {name: 'fly-filter-template'}, visible: showFlyFilters"></div>
                <div data-bind="with: ReportResult" class="small">
                    <div data-bind="visible: !ReportData() && !($parent.matrixReady && $parent.matrixReady())">
                        <div class="report-spinner"></div>
                    </div>
                    <div data-bind="template: 'report-template', data: $data"></div>
                </div>
            </div>
            <div class="form-inline report-total" data-bind="visible: !noDashboardBorders()">
                <div class="small" data-bind="with: pager">
                    <div class="form-group pull-left total-records" data-bind="visible: totalRecords()>1 && $parent.ReportType() != 'Single'">
                        <span data-bind="text: 'Total Records: ' + totalRecords()"></span>
                    </div>
                    <div class="form-group pull-right" data-bind="visible: pages()>1 && $parent.ReportType() != 'Single'">
                        <div data-bind="template: 'pager-template', data: $data"></div>
                    </div>
                    <div class="clearfix"></div>
                </div>
            </div>
        </div>
    </div>
    <!-- /ko -->
    <!-- ko if: type === 'separator' -->
        <div class="grid-stack-item" data-bind="attr: {'gs-x': x, 'gs-y': y, 'gs-w': width, 'gs-h': height, 'gs-id': id,'data-type':'separator'}">
            <div data-bind="template: { name: 'line-separator-template', data: $data }"></div>
        </div>
    <!-- /ko -->
    <!-- ko if: type === 'text' -->
        <div class="grid-stack-item" data-bind="attr: {'gs-x': x, 'gs-y': y, 'gs-w': width, 'gs-h': height,'gs-id': id,'data-type':'text'}">
            <div data-bind="template:{name:'text-widget-template', data:$data}"></div>
        </div>
    <!-- /ko -->
    <!-- /ko -->
</div>

<!-- Report Builder -->
<div class="modal modal-fullscreen" id="modal-reportbuilder" role="dialog" aria-labelledby="myModalLabel" aria-hidden="true" style="padding-right: 0px !important;" data-bind="with: selectedReport">
    <div data-bind="template: {name: 'report-designer', data: $data}"></div>
</div>

<!-- Field Options Modal -->
<div class="modal" id="fieldOptionsModal" tabindex="-1" role="dialog" aria-hidden="true" data-bind="with: selectedReport">
    <div data-bind="template: {name: 'report-field-options', data: $data}"></div>
</div>

<!-- Link Edit Modal -->
<div class="modal" id="linkModal" tabindex="-1" role="dialog" aria-hidden="true" data-bind="with: selectedReport">
    <div data-bind="template: {name: 'report-link-edit', data: $data}"></div>
</div>

<!-- This renders the template -->
<div class="modal" id="pdfOptionsScheduleModal" tabindex="-1" aria-labelledby="pdfOptionsScheduleModalLabel" aria-hidden="true" data-bind="with: dashboard">
    <div data-bind="template: { name: 'pdf-options-schedule-template', data: $data  }"></div>
</div>
<!-- This renders the template -->
<div class="modal" id="wordOptionsScheduleModal" tabindex="-1" aria-labelledby="wordOptionsScheduleModalLabel" aria-hidden="true" data-bind="with: dashboard">
    <div data-bind="template: { name: 'word-options-schedule-template', data: $data }"></div>
</div>

<div class="modal" id="wordOptionsModal" tabindex="-1" aria-labelledby="wordOptionsModalLabel" aria-hidden="true" data-bind="with: selectedReport">
    <div data-bind="template: { name: 'word-options-template', data: $data  }"></div>
</div>
<div class="modal" id="pdfOptionsModal" tabindex="-1" aria-labelledby="pdfOptionsModalLabel" aria-hidden="true" data-bind="with: selectedReport">
    <div data-bind="template: { name: 'pdf-options-template', data: $data  }"></div>
</div>
<div class="modal" id="exportAllWordOptionsModal" tabindex="-1" aria-labelledby="exportAllWordOptionsModalLabel" aria-hidden="true" data-bind="with: dashboard">
    <div data-bind="template: { name: 'word-options-template', data: $data  }"></div>
</div>
<div class="modal" id="exportAllPdfOptionsModal" tabindex="-1" aria-labelledby="exportAllPdfOptionsModalLabel" aria-hidden="true" data-bind="with: dashboard">
    <div data-bind="template: { name: 'pdf-options-template', data: $data  }"></div>
</div>
<!-- Schedule Dashboard Modal -->
<div class="modal" id="modal-schedule-dashboard" tabindex="-1" aria-labelledby="scheduleDashboardModalLabel" aria-hidden="true">
    <div class="modal-dialog modal-lg">
        <div class="modal-content" data-bind="with: scheduleDashboardModal">
            <div class="modal-header">
                <h5 class="modal-title" id="scheduleDashboardModalLabel">
                    <i class="fa fa-hourglass me-2"></i> Schedule Dashboard
                </h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <h6 data-bind="text: dashboardName" class="mb-3"></h6>
                <div data-bind="template: { name: 'report-schedule', data: $parent.dashboard }"></div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="button" class="btn btn-primary" data-bind="click: saveSchedule">Save Schedule</button>
            </div>
        </div>
    </div>
</div>

<div class="modal" id="textWidgetModal" tabindex="-1">
    <div class="modal-dialog modal-lg">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title" data-bind="text: textModalTitle"></h5>
                <button class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
                <textarea id="textEditor"></textarea>
                <br />
                <div class="field-quick-menu dr-format-tab mt-2 small" data-bind="with: textStyle">
                    <div class="dr-format-section">Widget Settings</div>
                    <div class="field-quick-row">
                        <span class="field-quick-label me-1" style="width: auto;">Background</span>
                        <input type="color" class="dr-swatch" title="Widget background color" data-bind="value: backColor, valueUpdate: 'input', css: { 'dr-color-unset': !backColor() }" />
                        <button type="button" class="btn btn-sm btn-link text-muted p-0 ms-1" title="No background" data-bind="visible: backColor(), click: function () { backColor(''); }"><i class="fa fa-times"></i></button>
                        <span class="field-quick-label ms-3">Border</span>
                        <button type="button" class="btn btn-sm btn-outline-secondary field-quick-btn" title="No border" data-bind="click: function () { border('none'); }, css: { active: border() === 'none' }"><i class="fa fa-ban"></i></button>
                        <button type="button" class="btn btn-sm btn-outline-secondary field-quick-btn" title="Thin border" data-bind="click: function () { border('thin'); }, css: { active: border() === 'thin' }"><i class="fa fa-square-o"></i></button>
                        <button type="button" class="btn btn-sm btn-outline-secondary field-quick-btn" title="Thick border" data-bind="click: function () { border('thick'); }, css: { active: border() === 'thick' }"><i class="fa fa-square-o" style="-webkit-text-stroke: 1.2px;"></i></button>
                        <input type="color" class="dr-swatch ms-1" title="Widget border color" data-bind="value: borderColor, valueUpdate: 'input', visible: border() != 'none', css: { 'dr-color-unset': !borderColor() }" />
                    </div>
                </div>
            </div>
            <div class="modal-footer">
                <button class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                <button class="btn btn-primary" data-bind="click: saveTextWidget">
                    Save
                </button>
            </div>
        </div>
    </div>
</div>
    <script type="text/html" id="kpi-settings">
    <div class="chart-container pull-right">
        <button class="btn btn-light btn-sm d-flex align-items-center mt-2 chart-settings-btn"
              type="button"  data-bind="click: toggleKpiSettings()" title="KPI Settings">
            <i class="fa fa-cog"></i>
        </button>
        <div class="kpi-settings-panel border p-2 shadow-sm bg-light"
             data-bind="visible: showKpiSettings">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <button  type="button" class="btn btn-sm btn-close" data-bind="click: toggleKpiSettings()"></button>
                <h6 class="mb-0">KPI Settings</h6>
            </div>
            <ul class="nav nav-tabs nav-sm mb-2 small">
                <li class="nav-item">
                    <a class="nav-link active"
                       data-bs-toggle="tab"
                       data-bind="attr: { href: '#kpiTab-' + ReportID() }">
                        KPI
                    </a>
                </li>
            </ul>
            <div class="tab-content small">
                <!-- KPI Tab -->
                <div class="tab-pane fade show active"
                     data-bind="attr: { id: 'kpiTab-' + ReportID() }">
                    <div class="mb-2">
                        <label class="form-label small">Font Size</label>
                        <input type="number"
                               class="form-control form-control-sm"
                               min="10" max="100"
                               data-bind="value: kpiSettings().fontSize, event: { input: updateKpi }">
                    </div>
                    <div class="mb-2">
                        <label class="form-label small">Alignment</label>
                        <select class="form-select form-select-sm"
                                data-bind="value: kpiSettings().alignment, event: { change: updateKpi }">
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                        </select>
                    </div>
                    <div class="mb-2">
                        <label class="form-label small">Font Color</label>&nbsp;&nbsp;&nbsp;&nbsp;
                        <label class="form-label small">Back Color</label><br />
                        <input type="color" class="color-picker"
                               data-bind="value: kpiSettings().fontColor,event: { change: updateKpi }"/>
                               &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                        <input type="color" class="color-picker"
                               data-bind="value: kpiSettings().backColor,event: { change: updateKpi }"/>
                    </div>
                    <div data-bind="visible:showPriorInKpi()" class="mb-2">
                        <label class="form-label small">Rate Color (+ / -)</label><br />
                        <input type="color" class="color-picker"
                               data-bind="value: kpiSettings().positiveColor, event: { change: updateKpi }"/> +
                        <input type="color" class="color-picker"
                               data-bind="value: kpiSettings().negativeColor, event: { change: updateKpi }"/> -
                    </div>
                    <div class="mb-2">
                        <label class="form-label small">Number Format</label>
                        <select class="form-select form-select-sm"
                                data-bind="value: kpiSettings().numberFormat, event: { change: updateKpi }">
                            <option value="number">Number</option>
                            <option value="currency">Currency</option>
                            <option value="custom">Custom Format</option>
                        </select>
                        <input type="text"
                               class="form-control form-control-sm mt-2"
                               placeholder="e.g. #,###.00"
                               data-bind="value: kpiSettings().customFormat,
                                          visible: kpiSettings().numberFormat() === 'custom',
                                          valueUpdate:'input',
                                          event:{ input:updateKpi }">
                    </div>
                    <div data-bind ="visible: kpiSettings().numberFormat() === 'currency'" class="mb-2">
                        <label class="form-label small">Currency Symbol</label>
                        <select class="form-select form-select-sm"
                                data-bind="value: kpiSettings().currencySymbol,event:{ change:updateKpi }">
                            <option value="$">USD ($)</option>
                            <option value="€">Euro (€)</option>
                            <option value="£">Pound (£)</option>
                            <option value="₹">Indian Rupee (₹)</option>
                            <option value="Rs">Rupee (Rs)</option>
                        </select>
                    </div>
                    <div class="mb-2">
                        <label class="form-label small">Short Format</label>
                        <select class="form-select form-select-sm"
                                data-bind="value: kpiSettings().shortFormat,event:{ change:updateKpi }">
                            <option value="none">None</option>
                            <option value="thousand">Thousands (K)</option>
                            <option value="million">Millions (M)</option>
                            <option value="billion">Billions (B)</option>
                        </select>
                    </div>
                    <div class="d-flex justify-content-end mb-2">
                        <button class="btn btn-sm"
                                data-bind="click: copyKpiFormat"
                                title="Copy Format">
                            <i class="fa fa-copy"></i>
                        </button>
                        <button class="btn btn-sm"
                                data-bind="click: pasteKpiFormat"
                                title="Paste Format">
                            <i class="fa fa-paste"></i>
                        </button>
                         <button class="btn btn-sm"
                                data-bind="click: clearKpiSettings"
                                title="Clear">
                                <i class="fa fa-close"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</script>
</asp:Content>