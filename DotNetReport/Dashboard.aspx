<%@ Page Title="" Language="C#" MasterPageFile="~/DotNetReport/ReportLayout.Master" AutoEventWireup="true" CodeBehind="Dashboard.aspx.cs" Inherits="ReportBuilder.WebForms.DotNetReport.Dashboard" %>
<asp:Content ID="Content1" ContentPlaceHolderID="head" runat="server">
<link rel="stylesheet" href="../Scripts/gridstack/gridstack.min.css" />
<style type="text/css">
    .report-chart {
        min-height: auto !important;
    }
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
                    dashboards.push({ id: d.Id, name: d.Name, description: d.Description, selectedReports: d.SelectedReports, schedule: d.Schedule, userId: d.UserId, userRoles: d.UserRoles, viewOnlyUserId: d.ViewOnlyUserId, viewOnlyUserRoles: d.ViewOnlyUserRoles, clientId: d.ClientId });
                });

                var dashboardId = parseInt(queryParams.id || 0);
                if (!dashboardId && dashboards.length > 0) { dashboardId = dashboards[0].id; }

                ajaxcall({ url: svc + 'LoadSavedDashboard', data: { id: dashboardId || null, adminMode: adminMode } }).done(function (reportsData) {
                    if (reportsData.d) { reportsData = reportsData.d; }
                    _.forEach(reportsData, function (r) {
                        reports.push({ reportSql: r.ReportSql, reportId: r.ReportId, reportFilter: r.ReportFilter, connectKey: r.ConnectKey, x: r.X, y: r.Y, width: r.Width, height: r.Height });
                    });

                    ajaxcall({ url: svc + 'GetUsersAndRoles' }).done(function (data) {
                        if (data.d) { data = data.d; }

                        var vm = new dashboardViewModel({
                            runReportUrl: svc + "Report",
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
                            reports: reports,
                            dashboards: dashboards,
                            users: data.users,
                            userRoles: data.userRoles,
                            currentUserId: data.currentUserId,
                            allowAdmin: data.allowAdminMode,
                            dataFilters: data.dataFilters,
                            dashboardId: dashboardId,
                            runExportUrl: svc,
                            printReportUrl: window.location.protocol + "//" + window.location.host + "/DotnetReport/ReportPrint.aspx",
                            getTimeZonesUrl: svc + "GetAllTimezones",
                            getDashbordsUrl: svc + 'GetDashboards',
                            loadSavedDashbordUrl: svc + 'LoadSavedDashboard'
                        });

                        vm.init().done(function () {
                            vm.loadDashboard(dashboardId).done(function () {
                                if ($.unblockUI) {
                                    $.unblockUI();
                                }
                                ko.applyBindings(vm);
                                setTimeout(() => {
                                    $('.grid-stack').show();
                                    const grid = GridStack.init({
                                        cellHeight: 60,
                                        margin: 10,
                                        resizable: {
                                            handles: 'se, sw, ne, nw, n, e, s, w'
                                        },
                                        oneColumnSize: 768
                                    });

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

<div class="row" style="display: none" data-bind="visible: currentDashboard">
    <div class="col-12 d-flex flex-wrap justify-content-between align-items-center">
        <ul class="nav nav-tabs flex-grow-1" data-bind="foreach: dashboards">
            <li class="nav-item">
                <h2>
                    <a class="nav-link" href="#" data-bind="text: name, click: function() { $parent.selectDashboard(id);}, css: { 'active': $parent.currentDashboard().id === id, 'selected-tab': $parent.currentDashboard().id === id }"></a>
                </h2>
            </li>
        </ul>
        <div class="d-flex flex-wrap align-items-end gap-2 mt-2 mt-md-0 border-bottom" style="padding-top: 21px;">            
            <div class="dropdown">
                <button class="btn btn-light btn-sm dropdown-toggle" data-bs-toggle="dropdown" aria-expanded="false">
                    <i class="fa fa-pencil-square"></i>
                    <span>Manage</span>
                </button>
                <ul class="dropdown-menu">
                    <li class="dropdown dropdown-hover">
                        <a href="#" class="dropdown-toggle dropdown-item" data-bs-toggle="dropdown" role="button" aria-expanded="false" data-bind="click: function() { newReport(true) }, visible: currentDashboard().canManage || adminMode()">
                            <span class="fa fa-plus"></span> Add New Report
                        </a>
                        <ul class="dropdown-menu">
                            <li>
                                <a class="dropdown-item" href="#" data-bind="click: function() { newReport(false) }">
                                    <span class="fa fa-pencil"></span> Add using Standard Designer
                                </a>
                            </li>
                            <li>
                                <a class="dropdown-item" href="#" data-bind="click: function() { newReport(true) }">
                                    <span class="fa fa-bolt"></span> Add using Smarter Designer
                                </a>
                            </li>
                        </ul>
                    </li>
                    <li>
                        <button class="dropdown-item" data-bs-toggle="modal" data-bs-target="#add-dashboard-modal" data-bind="click: editDashboard, visible: currentDashboard().canManage || adminMode()">
                            <i class="fa fa-pencil"></i>
                            <span>Edit Dashboard</span>
                        </button>
                    </li>
                    <li>
                        <button class="dropdown-item" data-bs-toggle="modal" data-bs-target="#add-dashboard-modal" data-bind="click: newDashboard">
                            <i class="fa fa-dashboard"></i>
                            <span>Add a New Dashboard</span>
                        </button>
                    </li>
                    <li>
                        <button class="dropdown-item" data-bind="click: RefreshAllReports">
                            <i class="fa fa-refresh"></i>
                            <span>Refresh</span>
                        </button>
                    </li>
                    <li>
                        <button class="dropdown-item" data-bind="click: addLineSeparator">
                            <i class="fa fa-minus"></i>
                            <span>Add Line Separator</span>
                        </button>
                    </li>
                    <li>
                        <button class="dropdown-item" data-bind="click: openAddTextModal">
                            <i class="fa fa-font"></i>
                            <span>Add Text</span>
                        </button>
                    </li>
                </ul>
            </div>
            <div class="dropdown">
                <button class="btn btn-light btn-sm dropdown-toggle" data-bs-toggle="dropdown" aria-expanded="false">
                    <i class="fa fa-download"></i>
                    <span>Export</span>
                </button>
                <ul class="dropdown-menu">
                    <li><a class="dropdown-item" href="#" data-bind="click: function() { return appSettings.showPageSize ? ExportAllPdfReportsWithPageOption() : ExportAllPdfReports('',''); }, hidden: appSettings.useAltPdf"><i class="fa fa-file-pdf-o"></i> Pdf</a></li>
                    <li><a class="dropdown-item" href="#" data-bind="click: function() { return appSettings.showPageSize ? ExportAllPdfAltReportsWithPageOption() : ExportAllPdfAltReports('',''); }, visible: appSettings.useAltPdf"><i class="fa fa-file-pdf-o"></i> Pdf</a></li>
                    <li><a class="dropdown-item" href="#" data-bind="click: ExportAllExcelReports"><i class="fa fa-file-excel-o"></i> Excel</a></li>
                    <li data-bind="visible: canDrilldown"><a class="dropdown-item" href="#" data-bind="click: ExportAllExcelExpandedReports"><i class="fa fa-file-excel-o"></i> Excel (Expanded)</a></li>
                    <li><a class="dropdown-item" href="#" data-bind="click: function() { return appSettings.showPageSize ? ExportAllWordReportsWithPageOption() : ExportAllWordReports('','');}"><i class="fa fa-file-word-o"></i> Word</a></li>
                    <li><a class="dropdown-item" href="#" data-bind="click: PrintDashboard"><i class="fa fa-print"></i> Print</a></li>
                </ul>
            </div>
            <div data-bind="if: currentDashboard().canManage || adminMode()">
                <div class="btn btn-light btn-sm d-flex align-items-center gap-2">
                    <div class="form-check form-switch m-0">
                        <input class="form-check-input" id="arrange-mode" type="checkbox" data-bind="checked: arrangeDashboard">
                    </div>
                    <span>Arrange</span>
                </div>
            </div>
            <div class="btn-group btn-group-sm" role="group">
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
        </div>
    </div>
</div>

<div class="d-flex justify-content-between">
    <div class="row" style="display: none" data-bind="visible: currentDashboard">
        <div data-bind="with: currentDashboard">
            <p data-bind="text: description"></p>
        </div>
    </div>
</div>

<div class="padded-top"></div>

<div class="row">
    <div class="col-md-12">
        <div data-bind="template: {name: 'fly-filter-template'}"></div>
        <br />
    </div>
</div>

<div class="centered" style="display: none;" data-bind="visible: dashboards().length == 0 ">
    No Dashboards yet. Click below to Start<br />
    <button class="btn btn-lg btn-primary" data-bs-toggle="modal" data-bs-target="#add-dashboard-modal"><i class="fa fa-dashboard"></i> Create a New Dashboard</button>
</div>

<div class="modal modal-fullscreen" id="add-dashboard-modal" tabindex="-1" aria-labelledby="add-dashboard-modal-label" aria-hidden="true">
    <div class="modal-dialog" role="document">
        <div class="modal-content" data-bind="with: dashboard">
            <div class="modal-header">
                <h4 class="modal-title" id="add-dashboard-modal-label"><span data-bind="text: Id() ? 'Edit' : 'Add'"></span> Dashboard</h4>
                <button type="button" class="btn-close" data-bs-dismiss="modal" data-bind="click: $root.onModalCloseClicked" aria-label="Close"></button>
            </div>
            <div class="modal-body">
                <div class="mb-4 card card-body">
                    <div class="row mb-3">
                        <label class="col-md-3 col-form-label">Name</label>
                        <div class="col-md-6">
                            <input class="form-control" data-val="true" data-val-required="Dashboard Name is required." type="text" data-bind="value: Name" placeholder="Dashboard Name, e.g., Sales, Accounting" id="add-dash-name" required />
                        </div>
                    </div>
                    <div class="row mb-3">
                        <label class="col-md-3 col-form-label">Description</label>
                        <div class="col-md-6">
                            <textarea class="form-control" data-bind="value: Description" placeholder="Optional Description for the Dashboard"></textarea>
                        </div>
                    </div>
                </div>

                <div class="mb-4 card card-body">
                    <div class="row align-items-center mb-3">
                        <div class="col-md-6">
                            <h5><i class="fa fa-paperclip"></i> Choose Reports for the Dashboard</h5>
                        </div>
                        <div class="col-md-6">
                            <input type="text" class="form-control" placeholder="Search Report by Name or Description..." data-bind="textInput: $parent.searchReports" />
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
                                        <span class="fa" data-bind="css: {'fa-file': reportType=='List', 'fa-th-list': reportType=='Summary', 'fa-bar-chart': reportType=='Bar', 'fa-pie-chart': reportType=='Pie', 'fa-line-chart': reportType=='Line', 'fa-globe': reportType =='Map', 'fa-window-restore': reportType=='Treemap', 'fa-code': reportType=='Html'}" style="font-size: 14pt; color: #808080"></span>
                                        <span data-bind="highlightedText: { text: reportName, highlight: $parent.searchReports, css: 'highlight' }"></span>
                                    </label>
                                </div>
                                <p class="list-group-item-text small" data-bind="text: reportDescription"></p>
                            </li>
                        </ul>
                    </div>

                    <div data-bind="if: !$parent.searchReports()" class="list-group mb-3">
                        <div data-bind="foreach: $parent.reportsAndFolders">
                            <div class="list-group-item">
                                <a role="button" class="d-flex justify-content-between align-items-center" data-bs-toggle="collapse" data-bind="attr: {href: '#folder-' + folderId }" style="text-decoration: none; font-weight: normal;">
                                    <div class="d-flex align-items-center">
                                        <i class="fa fa-folder me-2 text-secondary"></i>
                                        <span data-bind="text: folder"></span>
                                    </div>
                                    <i class="fa fa-chevron-down"></i>
                                </a>
                                <div class="collapse mt-2" data-bind="attr: {id: 'folder-' + folderId }">
                                    <ul class="list-group list-group-flush" data-bind="foreach: reports">
                                        <li class="list-group-item">
                                            <div class="form-check">
                                                <input class="form-check-input" type="checkbox" data-bind="checked: selected">
                                                <label class="form-check-label">
                                                    <i class="fa" data-bind="css: {'fa-file': reportType=='List', 'fa-th-list': reportType=='Summary', 'fa-bar-chart': reportType=='Bar', 'fa-pie-chart': reportType=='Pie', 'fa-line-chart': reportType=='Line', 'fa-globe': reportType =='Map', 'fa-window-restore': reportType=='Treemap', 'fa-code': reportType=='Html'}" style="font-size: 14pt; color: #808080"></i>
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
                <div class="card card-body mb-3">
                    <h5><i class="fa fa-hourglass"></i>&nbsp;Choose Schedule</h5>
                    <div data-bind="template: {name: 'report-schedule'}"></div>
                </div>

                <div data-bind="visible: $parent.adminMode" class="card card-body mb-3">
                    <div data-bind="template: {name: 'manage-access-template', data: manageAccess}"></div>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-danger" data-bind="click: $root.deleteDashboard, visible: Id">Delete Dashboard</button>
                <button type="button" class="btn btn-primary" data-bind="click: $root.saveDashboard">Save Dashboard</button>
            </div>
        </div>
    </div>
</div>


<div class="grid-stack" style="display: none;">
    <!-- ko foreach: dashboardItems -->
    <!-- ko if: type === 'report' -->
    <div class="grid-stack-item" data-bind="attr: {'gs-x': x, 'gs-y': y, 'gs-w': width, 'gs-h': height, 'gs-id': ReportID,'data-type':'report'}">
        <div class="card" data-bind="attr: {class: 'card ' + panelStyle + ' grid-stack-item-content'}, css: { expanded: isExpanded }, style: { border: noDashboardBorders() ? 'none' : '', 'box-shadow': noDashboardBorders() ? 'none' : '','background-color': $parent.getCardBackground($data) }" style="overflow-y: hidden;">
            <div class="padded-div" style="padding-bottom: 0; margin-bottom: 0;">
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
                        <li class="dropdown dropdown-hover">
                            <a href="#" class="dropdown-toggle dropdown-item" data-bs-toggle="dropdown" role="button" aria-expanded="false" data-bind="click: editReportAi">
                                <span class="fa fa-pencil"></span> Edit
                            </a>
                            <ul class="dropdown-menu small">
                                <li>
                                    <a class="dropdown-item" href="#" data-bind="click: openReport">
                                        <span class="fa fa-pencil"></span> Edit Standard
                                    </a>
                                </li>
                                <li>
                                    <a class="dropdown-item" href="#" data-bind="click: editReportAi">
                                        <span class="fa fa-bolt"></span> Edit Smarter
                                    </a>
                                </li>
                            </ul>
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
                            <a href="#" class="dropdown-item" data-bs-toggle="modal" data-bs-target="#sqlModal" data-bind="visible: $parent.adminMode, click: getCode">
                                <span class="fa fa-code"></span> Report Code
                            </a>
                        </li>
                    </ul>

                </div>

                <h2 class="pull-left" data-bind="text: ReportName"></h2>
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
            <div data-bind="if: activeDesign()">
                <div data-bind="template: 'report-designer-compact'"></div>
            </div>
            <div class="card-body list-overflow-auto" style="padding-top: 0; margin-top: 0;">                
                <p data-bind="html: ReportDescription, visible: ReportDescription"></p>
                <div data-bind="template: {name: 'fly-filter-template'}, visible: showFlyFilters"></div>
                <div data-bind="with: ReportResult" class="small">
                    <div data-bind="visible: !ReportData()">
                        <div class="report-spinner"></div>
                    </div>
                    <div data-bind="template: 'report-template', data: $data"></div>
                </div>
            </div>
            <div class="form-inline" data-bind="ifnot: noDashboardBorders">
                <div class="small" data-bind="with: pager">
                    <div class="form-group pull-left total-records" data-bind="if: totalRecords()>1 && $parent.ReportType() != 'Single'">
                        <span data-bind="text: 'Total Records: ' + totalRecords()"></span><br />
                    </div>
                    <div class="form-group pull-right" data-bind="if: pages()>1 && $parent.ReportType() != 'Single'">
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
<script type="text/html" id="line-separator-template">
    <div class="grid-stack-item-content position-relative p-2" data-bind="css: { card: $root.arrangeDashboard }">
        <hr data-bind="style: { borderTop: thickness() + 'px solid ' + color() }" class="m-0">
        <div data-bind="visible: $root.arrangeDashboard" class="dropdown position-absolute" style="top:-5px; right:0; z-index:2000;">
            <button class="btn btn-sm btn-light" type="button" data-bs-toggle="dropdown">
                <i class="fa fa-ellipsis-v"></i>
            </button>
               <ul class="dropdown-menu dropdown-menu-end p-2 bg-light small">
                    <li class="d-flex align-items-center gap-2 mb-2">
                        <label class="form-label small mb-0">Line Color</label>
                        <input type="color" class="color-picker" data-bind="value: color,valueUpdate: 'input',event: { change: () => $root.onWidgetChange($data)}">
                    </li>

                    <li class="d-flex align-items-center gap-2 mb-2">
                        <label class="mb-0">Thickness</label>
                        <input type="number"
                               min="1"
                               max="10"
                               data-bind="value: thickness,valueUpdate: 'input',event: { change: () => $root.onWidgetChange($data)}"
                               class="form-control form-control-sm"
                               style="width:50px">
                    </li>

                    <li>
                        <button class="dropdown-item text-danger" data-bind="click: deleteSeparator">
                            <i class="fa fa-trash me-2"></i>
                            Delete
                        </button>
                    </li>
                </ul>
        </div>
    </div>
</script>
<script type="text/html" id="text-widget-template">
    <div class="grid-stack-item-content position-relative p-2" data-bind="css: { card: $root.arrangeDashboard }">
        <div data-bind="html: decodeURIComponent(text())"></div>
        <div class="position-absolute" style="top:3px; right:4px; z-index:2000;" data-bind="visible: $root.arrangeDashboard">
            <div class="dropdown">
                <button class="btn btn-sm btn-light"
                        type="button"
                        data-bs-toggle="dropdown"
                        aria-expanded="false">
                    <i class="fa fa-ellipsis-v"></i>
                </button>
                <ul class="dropdown-menu dropdown-menu-end">
                    <li>
                        <button class="dropdown-item"
                                data-bind="click: $root.openTextEditor">
                            <i class="fa fa-edit me-2"></i>
                            Edit
                        </button>
                    </li>
                    <li>
                        <button class="dropdown-item text-danger"
                                data-bind="click: deleteText">
                            <i class="fa fa-trash me-2"></i>
                            Delete
                        </button>
                    </li>
                </ul>
            </div>
        </div>
    </div>
</script>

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
<div class="modal" id="textWidgetModal" tabindex="-1">
    <div class="modal-dialog modal-lg">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title" data-bind="text: textModalTitle"></h5>
                <button class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
                <textarea id="textEditor"></textarea>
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


</asp:Content>