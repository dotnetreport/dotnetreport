<%@ Page Title="" Language="C#" AutoEventWireup="true" CodeBehind="ReportPrint.aspx.cs" Inherits="ReportBuilder.WebForms.DotNetReport.ReportPrint" Async="false" validateRequest="false" %>

<!DOCTYPE html>
<html>

<head>
    <meta charset="utf-8" />
    <link rel="shortcut icon" href="/favicon.ico">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="keywords" content="ad-hoc reporting, reporting, asp .net reporting, asp .net report, report builder, ad hoc report builder, ad-hoc report builder, adhoc report, ad hoc reports, .net report viewer, reportviewer, sql reportviewer, report builder mvc, report mvc, report builder web forms, query builder, sql report builder,visual report builder,custom query,query maker" />
    <meta name="description" content="Ad hoc Reporting software that allows programmers to easily add Reporting functionality to their ASP .NET Web Software Solution" />
     <link href="../Content/themes/base/datepicker.css" rel="stylesheet" />
    <link href="../Content/themes/base/theme.css" rel="stylesheet" />
    <link href="../Content/font-awesome.min.css" rel="stylesheet" />
    <link href="../Content/css/select2.min.css" rel="stylesheet" />
    <link href="../Scripts/leaflet/leaflet.css" rel="stylesheet" />
    <link href="../Scripts/summernote/summernote-bs5.min.css" rel="stylesheet" />
    <link href="../Content/dotnetreport.css?v=6.0.0" rel="stylesheet" />
    <script type="text/javascript" src="https://www.gstatic.com/charts/loader.js"></script>
    <style type="text/css">
        .report-view {
            margin: 0 0px 0 0px;
            left: 0px !important;
            width: 100%;
            max-width: inherit;
            overflow-y: hidden;
        }

        .report-inner {
            margin: 0 0px 0 0px;
            left: 0px !important;
            overflow-y: hidden;
        }

        .table {
            width: 100%;
            margin-bottom: 1rem;
            color: #212529;
            border-collapse: collapse;
        }

            .table th,
            .table td {
                padding: 0.5rem;
                vertical-align: top;
                border: 1px solid #dee2e6;
            }

            .table-sm th,
            .table-sm td {
                padding: 0.25rem;
            }

        .table-borderless th,
        .table-borderless td,
        .table-borderless thead th,
        .table-borderless tbody + tbody {
            border: 0;
        }

        .table-striped tbody tr:nth-of-type(odd) {
            background-color: rgba(0, 0, 0, 0.05);
        }

        body * {
            left: 0 !important;
            visibility: visible !important;
        }

        .dr-render-rows {
            white-space: normal;
        }

            .dr-render-rows table {
                white-space: nowrap;
            }

        .filter-detail-logic {
            font-weight: 600;
            font-size: 0.8em;
        }
    </style>
</head>

<body>
   <div data-bind="with: ReportResult">

       <!-- ko ifnot: HasError -->
       <div class="report-view" data-bind="with: $root">
           <div style="margin-left: 25px;">
               <div data-bind="visible: useReportHeader">
                   <div id="report-header" width="900" height="120" data-bind="html: headerDesigner.headerHtml"></div>
               </div>
               <h2 data-bind="text: ReportName, visible: !HideReportName()"></h2>
               <p data-bind="html: ReportDescription">
               </p>
               <div data-bind="template: 'filter-details-summary'"></div>
           </div>

            <div class="report-chart" data-bind="attr: {id: 'chart_div_' + ReportID(), 'data-chart-uid': _chartUid}, visible: isChart"></div>
           <!--<div data-bind="with: $root">
           <div class="" data-bind="ifnot: EditFiltersOnReport">
               <div data-bind="template: {name: 'fly-filter-template'}"></div>
               <div style="padding-bottom: 20px;"></div>
           </div>
       </div>-->

           <div data-bind="with: ReportResult" class="report-inner" style="display: none;">
               <div data-bind="template: 'report-template', data: $data"></div>
           </div>
           <div style="margin-left: 25px;" data-bind="visible: useReportFooter">
               <div id="report-footer" width="900" data-bind="html: footerDesigner.footerHtml"></div>
           </div>
           <br />
       </div>
       <!-- /ko -->
       <!-- ko if: HasError -->
       <h2 data-bind="text: ReportName"></h2>
       <p data-bind="html: ReportDescription"></p>

       <h3>An unexpected error occured while running the Report</h3>
       <hr />
       <b>Error Details</b>
       <p class="report-inner" style="display: none;">
           <div data-bind="text: Exception"></div>
       </p>

       <!-- /ko -->

   </div>

   <script type="text/html" id="report-render">
       <div data-bind="with: ReportData">
              <div class="dr-render-rows" data-bind="foreach: Rows">
          <div data-bind="html: renderedHtml, css: { 'card-view': ($parents[$parents.length-1] || {}).cardView }"></div>

         <div data-bind="foreach: subReportsRan">
             <!-- ko if: !_isInline -->
             <div data-bind="template: { name: 'subreport-content', data: $data }"></div>
             <!-- /ko -->
             <!-- ko if: _isInline -->
             <div style="display:none" data-bind="moveToInlineContainer: $data"></div>
             <!-- /ko -->
         </div>
       </div>
       </div>
       <div class="clearfix"></div>
   </script>

   <script type="text/html" id="subreport-content">
       <div class="" style="padding-bottom: 20px;">
           <h2 data-bind="text: ReportName, visible: !_hideTitle"></h2>
           <div class="clearfix"></div>
           <div class="list-overflow-auto" style="padding-top: 0; margin-top: 0;">
               <p data-bind="html: ReportDescription, visible: ReportDescription"></p>
                <!-- ko if: !$data._isPlaceholder -->
                <div class="report-chart" data-bind="attr: {id: 'chart_div_' + ReportID(), 'data-chart-uid': _chartUid}, visible: isChart"></div>
                <!-- /ko -->
               <div data-bind="with: ReportResult" class="small">
                   <div data-bind="visible: !ReportData() && !HasError()">
                       <div class="report-spinner"></div>
                   </div>
                   <div class="alert alert-danger" data-bind="visible: HasError">
                       <b>An error occurred while running this sub report</b>
                       <div data-bind="text: Exception"></div>
                   </div>
                   <!-- ko if: !$parent._isPlaceholder -->
                   <div data-bind="template: 'report-template', data: $data"></div>
                   <!-- /ko -->
               </div>
           </div>
           <!-- ko if: !$data._isPlaceholder -->
           <div class="form-inline" data-bind="visible: !_hidePager">
               <div class="small" data-bind="with: pager">
                   <div class="form-group pull-left total-records" data-bind="if: totalRecords()>1 && $parent.ReportType() != 'Single'">
                       <span data-bind="text: 'Total Records: ' + totalRecords()"></span><br />
                   </div>
                   <div class="form-group pull-right" data-bind="if: pages()>1 && $parent.ReportType() != 'Single'">
                       <div data-bind="template: 'pager-template', data: $data"></div>
                   </div>
               </div>
           </div>
           <!-- /ko -->
       </div>
   </script>

   <script type="text/html" id="report-template">
       <!-- ko if: $parent.ReportType() == 'Pivot' -->
       <div data-bind="template: {name: 'report-pivot', data: $data }"></div>
       <!-- /ko -->
       <!-- ko if: $parent.ReportType() == 'Html' -->
       <div data-bind="template: {name: 'report-render', data: $data }"></div>
       <!-- /ko -->
       <!-- ko if: $parent.ReportType() != 'Pivot' && $parent.ReportType() != 'Html' && (!$parent.isChart() || $parent.ShowDataWithGraph()) -->
       <div class="clear-fix" style="clear: both;"></div>

       <div data-bind="foreach: outerGroupData">
           <!-- ko if: rows.length > 0 || ($parent.outerGroupData && $parent.outerGroupData().length == 1) -->
           <!-- ko ifnot: $data.bands -->
           <br />
           <div class="dr-group-heading" style="page-break-after: avoid; break-after: avoid;" data-bind="attr: { style: 'page-break-after: avoid; break-after: avoid; ' + ($parents[1].groupHeadingCss ? $parents[1].groupHeadingCss() : '') }"><h6 class="mb-0" data-bind="html: display"></h6></div>
           <div class="" style="padding-top: 5px;"></div>
           <!-- /ko -->
           <!-- ko foreach: $data.bands || [] -->
           <div class="dr-nested-band" data-bind="attr: { style: 'padding: 6px 8px; ' + vm.bandCss(depth) + (pageBreak ? ' break-before: page; page-break-before: always;' : '') + ' page-break-after: avoid; break-after: avoid;', title: label }">
               <span data-bind="text: vm.bandText($data)"></span>
           </div>
           <!-- /ko -->
           <div data-bind="visible: $data.bands" style="padding-top: 4px;"></div>

           <!-- ko if: $parents[1].ReportType() != 'Single'-->
           <div data-bind="template: {name: 'report-table', data: $parent.ReportData }"></div>
           <!-- /ko -->
           <!-- ko if: $parents[1].ReportType() == 'Single'-->
           <div data-bind="template: {name: 'report-widget', data: $parent.ReportData }"></div>
           <!-- /ko -->
           <!-- /ko -->
       </div>
       <!-- /ko -->
   </script>


   <script type="text/html" id="report-column-header">
       <!-- ko foreach: Columns -->
       <th data-bind="attr: { id: !IsPivotField ? fieldId : 'pivot--' + fieldName }, style: {'text-align': ko.unwrap($data.headerAlign) || (fieldAlign() && fieldAlign() !== 'Auto' ? fieldAlign() : '') || ($parent.headerStyle && $parent.headerStyle.align()) || (IsNumeric ? 'right' : 'left'), 'background-color': ko.unwrap(headerBackColor) || ($parent.headerStyle ? $parent.headerStyle.backColor() : ''), 'border-top': $parent.headerBorderCss ? $parent.headerBorderCss() : '', 'border-bottom': $parent.headerBorderCss ? $parent.headerBorderCss() : '', 'border-left': $parent.headerBorderCss ? $parent.headerBorderCss() : '', 'border-right': ($parent.headerBorderCss && $parent.headerBorderCss()) || '1px solid' }, hidden: outerGroup" style="border-right: 1px solid;">
           <div data-bind="style: {'width': fieldWidth}">
               <!-- ko if: $parents[3].useStoredProc ? $parents[3].useStoredProc() : ($parents[5].useStoredProc ? $parents[5].useStoredProc() : false) -->
               <span data-bind="text: fieldLabel() ? fieldLabel() : fieldName, style: {'color': ko.unwrap(headerFontColor) || ($parent.headerStyle ? $parent.headerStyle.fontColor() : ''), 'font-weight': (headerFontBold() || ($parent.headerStyle && $parent.headerStyle.bold())) ? 'bold' : 'normal'}"></span>
               <!-- /ko -->
               <!-- ko ifnot: $parents[3].useStoredProc ? $parents[3].useStoredProc() : ($parents[5].useStoredProc ? $parents[5].useStoredProc() : false)  -->
               <span data-bind="click: function(){ if (!IsPivotField) { $parents[pagerIndex($parents)].changeSort(SqlField); } }, style: {'color': ko.unwrap(headerFontColor) || ($parent.headerStyle ? $parent.headerStyle.fontColor() : ''), 'font-weight': (headerFontBold() || ($parent.headerStyle && $parent.headerStyle.bold())) ? 'bold' : 'normal'}">
                   <span data-bind="text: $parent.IsDrillDown() && fieldLabel2() ? fieldLabel2() : (fieldLabel() ? fieldLabel() : fieldName)"></span>
               </span>
               <!-- /ko -->
           </div>
       </th>
       <!-- /ko -->
   </script>

   <script type="text/html" id="report-widget">
        <div data-bind="style: { 'font-size': (FontSize ? FontSize : '48px'),'text-align': Alignment ? Alignment : 'center','color': FontColor ? FontColor : '#000000','background-color':BackColor ? BackColor : '#fff' }, kpiVerticalAlign: typeof VerticalAlignment !== 'undefined' ? VerticalAlignment : 'top'" style="width: 100%;">
           <span data-bind="visible: Rows.length < 1" title="No data found">/</span>

           <div data-bind="if: Rows.length > 0">
               <div data-bind="with: $parent.rows[0].Items[0]">
                    <span class="preserve-space" data-bind="html: $parent.formatKpiValue(Value, formattedVal())"></span>

                    <!-- ko if: $parent.Rows.length > 1 ? ($parents[$parents.length-2].showPriorInKpi != undefined ? $parents[$parents.length-2].showPriorInKpi() : $parents[$parents.length-1].showPriorInKpi()) : false -->
                   <div data-bind="style: {'font-size': '20px'}" class="text-muted">
                        <span data-bind="text: $parent.comparisonLabel"></span>: <span class="preserve-space" data-bind="html: $parent.formatKpiValue($parent.Rows[1].Items[0].Value, $parent.Rows[1].Items[0].formattedVal)"></span>
                        <span data-bind="style: {'color': $parent.calculateRate() > 0 ? $parent.PositiveColor : $parent.NegativeColor, 'font-size': '20px'}">
                           <i data-bind="css: $parent.calculateRate() > 0 ? 'fa fa-arrow-up' : 'fa fa-arrow-down'"></i>
                           <span data-bind="html: Math.abs($parent.calculateRate()) + '%'"></span>
                       </span>
                   </div>
                   <!-- /ko -->

               </div>
           </div>
       </div>
   </script>

   <script type="text/html" id="report-column">
       <!-- ko foreach: Items -->
       <td data-bind="hidden: outerGroup, style: {'background-color': _backColor ?? ($data.cellBack ? $data.cellBack($data, $parentContext.$index ? $parentContext.$index() : 0) : backColor()), 'color': _fontColor ?? ($data.cellFont ? $data.cellFont($data, $parentContext.$index ? $parentContext.$index() : 0) : fontColor()), 'border': $data.rowBorderCss ? $data.rowBorderCss() : '', 'font-weight': fontBold() || _fontBold ? 'bold' : 'normal', 'text-align': (fieldAlign() && fieldAlign() !== 'Auto' ? fieldAlign() : '') || ($data.rowAlign ? $data.rowAlign() : '') || (Column.IsNumeric ? 'right' : 'left')}">
           <div data-bind="style: {'width': fieldWidth }, css: { 'text-wrap': fieldWidth }">
               <!-- ko if: LinkTo-->
               <a data-bind="attr: {href: LinkTo}" target="_blank"><span class="preserve-space" data-bind="html: formattedVal"></span></a>
               <!-- /ko-->
               <!-- ko ifnot: LinkTo-->
               <span class="preserve-space" data-bind="html: formattedVal"></span>
               <!-- /ko-->
           </div>
       </td>
   </script>

   <script type="text/html" id="report-pivot">
       <div class="table-responsive" data-bind="with: ReportData">
           <table class="table table-striped table-hover table-condensed">
               <thead style="position: sticky; top: -1px; z-index: 2;">
                   <tr>
                       <th></th>
                       <!-- ko foreach: Rows -->
                       <th>
                           <span class="preserve-space" data-bind="text: Items[0].FormattedValue"></span>
                       </th>
                       <!-- /ko -->
                   </tr>
               </thead>
               <tbody data-bind="foreach: Columns">
                   <tr>
                       <!-- ko if: $index() > 0 -->
                       <td>
                           <span data-bind="text: fieldLabel || ColumnName"></span>
                       </td>
                       <!-- ko foreach: $parent.Rows -->
                       <td data-bind="style: {'background-color': $parent.backColor, 'color': $parent.fontColor, 'font-weight': $parent.fontBold() ? 'bold' : 'normal', 'text-align': $parent.fieldAlign ? $parent.fieldAlign : ($parent.IsNumeric ? 'right' : 'left') }">
                           <span class="preserve-space" data-bind="text: Items[$parentContext.$index()].FormattedValue"></span>
                       </td>
                       <!-- /ko -->
                       <!-- /ko -->
                   </tr>
               </tbody>
           </table>

       </div>

   </script>

   <script type="text/html" id="report-table">
       <div class="table-responsive">
           <table class="table table-hover table-condensed" data-bind="attr: {class: 'table table-striped table-hover table-condensed ' + $parents[2].selectedStyle()}">
                <thead style="position: sticky; top: -1px; z-index: 2;" data-bind="if: !$parents[2].noHeaderRow(), attr: {id: 'report-table-head' + $parents[2].ReportID(), 'data-table-uid': $parents[2]._chartUid}">
                   <tr class="no-highlight" data-bind="sortableColumns: { handle: '.sortable', cursor: 'move', placeholder: 'drop-highlight',selectedFields: $parents[2].SelectedFields }">                        
                       <!-- ko template: 'report-column-header', data: $data -->
                       <!-- /ko-->
                   </tr>
               </thead>
                <tbody data-bind="attr: {id: 'report-table-body' + $parents[2].ReportID(), 'data-table-uid': $parents[2]._chartUid}">
                   <tr style="display: none;" data-bind="visible: Rows.length < 1">
                       <td data-bind="attr:{colspan: Columns.length + 1}">
                           No records found
                       </td>
                   </tr>

                    <!-- ko if: !$parents[2].useRenderTable() -->
                    <!-- ko foreach: $parent.rows  -->
                    <tr>
                        <!-- ko template: 'report-column', data: $data -->
                        <!-- /ko-->
                    </tr>
                    <!-- ko if: isExpanded -->
                    <tr>
                        <td style="width: 30px;"></td>
                        <td data-bind="attr:{colspan: $parent.Columns.length }" style="padding-left: 0px;">
                            <div data-bind="visible: !DrillDownData()">
                                <div class="report-spinner"></div>
                            </div>
                            <!-- ko if: DrillDownData -->
                            <table class="table table-striped table-hover table-condensed" data-bind="with: DrillDownData">
                                <thead>
                                    <tr class="no-highlight">
                                        <!-- ko template: 'report-column-header', data: $data -->
                                        <!-- /ko-->
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr style="display: none;" data-bind="visible: Rows && Rows.length < 1">
                                        <td data-bind="attr: {colspan: Columns.length}">
                                            No records found
                                        </td>
                                    </tr>
                                    <!-- ko foreach: Rows  -->
                                    <tr>
                                        <!-- ko template: 'report-column', data: $data -->
                                        <!-- /ko-->
                                    </tr>
                                    <!-- /ko -->
                                </tbody>
                            </table>
                            <!-- /ko -->
                        </td>
                    </tr>
                    <!-- /ko -->
                    <!-- ko if: nonInlineSubReports().length > 0 -->
                    <tr>
                        <td data-bind="attr:{colspan: $parent.Columns.length }" style="padding-left: 0px;">
                            <div data-bind="foreach: nonInlineSubReports">
                                <div data-bind="template: { name: 'subreport-content', data: $data }"></div>
                            </div>
                        </td>
                    </tr>
                    <!-- /ko -->
                    <!-- /ko -->
                    <!-- /ko-->
                </tbody>
                <!-- ko if: $parentContext.$parent.SubTotals().length == 1 && $parentContext.$parentContext.$parent.OuterGroupColumns().length == 0 && $parentContext.$parentContext.$parent.totalRowFormat() == 'row' -->
                <tfoot data-bind="foreach: $parentContext.$parent.SubTotals">
                    <tr class="sub-total">
                        <!-- ko foreach: Items -->
                        <!-- ko if: Value != 'NA' && Value != 'NaN' && !outerGroup() -->
                        <td data-bind="style: {'background-color': _backColor ?? backColor(), 'color': _fontColor ?? fontColor(), 'font-weight': fontBold() || _fontBold ? 'bold' : 'normal', 'text-align': fieldAlign() ? fieldAlign() : 'right'}">
                            <div data-bind="style: {'width': fieldWidth }, attr: {'title': (Column.fieldLabel() || Column.ColumnName) + ' - ' +_aggregate }, visible:  _showInTotalRow != false">
                                <span class="preserve-space" data-bind="html: formattedVal"></span>
                            </div>
                        </td>
                        <!-- /ko -->
                        <!-- /ko -->
                    </tr>
                </tfoot>
                <!-- /ko -->
                <!-- ko if: $parentContext.$parentContext.$parent.subTotalPerGroup() && $parentContext.$parent.perGroupSubTotals().length > 0 && $parentContext.$parentContext.$parent.totalRowFormat() == 'row' -->
                <!-- ko if: $parentContext.$parent.perGroupSubTotals()[$parentContext.$data.groupIndex] && $parentContext.$parent.perGroupSubTotals()[$parentContext.$data.groupIndex].length > 0 -->
                <tfoot>
                    <tr class="sub-total" style="border-top: 2px solid #dee2e6;">
                        <!-- ko foreach: $parentContext.$parent.perGroupSubTotals()[$parentContext.$data.groupIndex] -->
                        <td data-bind="style: {'text-align': Column.IsNumeric ? 'right' : 'left', 'font-weight': 'bold'}">
                            <div data-bind="style: {'width': Column.fieldWidth}">
                                <span class="preserve-space" data-bind="text: formattedVal"></span>
                            </div>
                        </td>
                        <!-- /ko -->
                    </tr>
                </tfoot>
                <!-- /ko -->
                <!-- /ko -->
            </table>
            <!-- ko if: $parentContext.$parent.SubTotals().length > 0 && $parentContext.$parentContext.$parent.totalRowFormat() == 'table' && $parentContext.$parentContext.$parent.OuterGroupColumns().length == 0 -->
            <div class="mt-3" style="max-width: 450px;">
                <table class="table table-bordered table-sm">
                    <thead>
                        <tr>
                            <th>Field</th>
                            <th class="text-end">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        <!-- ko foreach: $parentContext.$parent.SubTotals()[0].Items -->
                        <!-- ko if: _showInTotalRow != false && Value != 'NA' && Value != 'NaN' -->
                        <tr>
                            <td data-bind="text: (Column.fieldLabel() || Column.ColumnName) + ' (' + _aggregate + ')'"></td>
                            <td class="text-end">
                                <span class="preserve-space" data-bind="html: formattedVal"></span>
                            </td>
                        </tr>
                        <!-- /ko -->
                        <!-- /ko -->
                    </tbody>
                </table>
            </div>
            <!-- /ko -->
            <!-- ko if: $parentContext.$parent.SubTotals().length > 0 && $parentContext.$parentContext.$parent.totalRowFormat() == 'table' && $parentContext.$parentContext.$parent.OuterGroupColumns().length > 0 && $parentContext.$parentContext.$parent.subTotalPerGroup() -->
            <!-- ko if: $parentContext.$parent.perGroupSubTotals()[$parentContext.$data.groupIndex] && $parentContext.$parent.perGroupSubTotals()[$parentContext.$data.groupIndex].length > 0 -->
            <div class="mt-3" style="max-width: 450px;">
                <table class="table table-bordered table-sm">
                    <thead>
                        <tr>
                            <th>Field</th>
                            <th class="text-end">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        <!-- ko foreach: $parentContext.$parent.perGroupSubTotals()[$parentContext.$data.groupIndex] -->
                        <!-- ko if: _showInTotalRow != false -->
                        <tr>
                            <td data-bind="text: Column.fieldLabel() || Column.ColumnName"></td>
                            <td class="text-end">
                                <span class="preserve-space" data-bind="text: formattedVal"></span>
                            </td>
                        </tr>
                        <!-- /ko -->
                        <!-- /ko -->
                    </tbody>
                </table>
            </div>
            <!-- /ko -->
            <!-- /ko -->
        </div>
    </script>
   <input type="hidden" id="exportId" value="<%= Session["ExportId"] %>" />

    <script src="../Scripts/jquery-3.7.1.min.js"></script>
    <script src="../Scripts/bootstrap.bundle.min.js"></script>
    <script src="../Scripts/jquery-ui-1.13.3.min.js"></script>
    <script src="../Scripts/jquery.validate.min.js"></script>
    <script src="../Scripts/knockout-3.5.1.js"></script>
    <script src="../Scripts/jquery.blockUI.js"></script>
    <script src="../Scripts/bootbox.min.js"></script>
    <script src="../Scripts/knockout-sortable.min.js"></script>
    <script src="../Scripts/select2.min.js"></script>
    <script src="../Scripts/lodash.min.js"></script>
    <script src="../Scripts/tribute.min.js"></script>
    <script src="../Scripts/summernote/summernote-bs5.min.js"></script>
    <script src="../Scripts/echarts.min.js"></script>
    <script src="../Scripts/leaflet/leaflet.js"></script>
    <script src="../Scripts/leaflet.heat/leaflet-heat.js"></script>
    <script src="../Scripts/dotnetreport-helper.js"></script>
    <script src="../Scripts/dotnetreport.js?v=6.0.0"></script>

    <style type="text/css">
        a[href]:after {
            content: none !important;
        }
        .report-chart {
            break-inside: avoid;
            page-break-inside: avoid;
        }
    </style>
    <script type="text/javascript">

        $(document).ready(function () {
            var data = {
                currentUserId: '<%= Model.UserId %>',
                currentUserRoles: ('<%= Model.CurrentUserRoles %>' || '').split(','),
                dataFilters: decodeHTMLEntities('<%= Model.DataFilters %>') ,
                clientId: '<%= Model.ClientId %>'
            };

            function decodeHTMLEntities(text) {
                var parser = new DOMParser();
                var dom = parser.parseFromString('<!doctype html><body>' + text, 'text/html');
                var decodedText = dom.body.textContent;

                // Remove new lines and carriage returns
                return decodedText.replace(/[\n\r]/g, '');
            }
            var exportId = $("#exportId").val();
            var svc = "/DotNetReport/ReportService.asmx/";
           if (!exportId) {
            ajaxcall({
                url: svc + "SaveExportSession",
                type: 'POST',
                async: false,
                noBlocking: true,
                data: JSON.stringify(data)
            }).done(function (result) {
                if (result && result.exportId) exportId = result.exportId;
            });
            }
            var vm = new reportViewModel({
                runReportUrl: svc + "Report",
                execReportUrl: svc + "RunReportUnAuth?exportId=" + exportId,
                runLinkReportUrl: svc + "RunReportLinkUnAuth?exportId=" + exportId,
                reportWizard: $("#filter-panel"),
                reportHeader: "report-header",
                lookupListUrl: svc + "GetLookupList",
                apiUrl: svc + "CallReportApiUnAuth?exportId=" + exportId,
                runReportApiUrl: svc + "RunReportApiUnAuth?exportId=" + exportId,
                reportFilter: htmlDecode('<%= Model.ReportFilter %>'),
                reportMode: "print",
                reportSql: '<%= Model.ReportSql %>',
                reportConnect: "<%= Model.ConnectKey %>",
                reportSeries: '<%= Model.ReportSeries %>',
                AllSqlQuries: '<%= Model.ReportSql %>',
                reportHeader: 'report-header',
                userSettings: data,
                dataFilters: JSON.parse(data.dataFilters || '{}'),
                reportData: JSON.parse(decodeHTMLEntities('<%= Model.ReportData.Replace("'", "\\'") %>')),
                getTimeZonesUrl: svc + "GetAllTimezones",
                previewEmailListUrl:svc + "PreviewEmailList",
                chartSize: { width: 800, height: 450 }
            });
        vm.pager.pageSize(10000);
        vm.adminMode(true);
        ko.applyBindings(vm);
        
        vm.headerDesigner.selectedHeaderClientId(data.clientId);
        vm.footerDesigner.selectedFooterClientId(data.clientId);

        function checkReportsLoaded() {
            var allReportsLoaded = true;

            if (vm.ReportResult && vm.ReportResult() && vm.ReportResult().ReportData) {
                var reportData = vm.ReportResult().ReportData;

                if (reportData && reportData() && reportData().Rows) {
                    var rows = ko.unwrap(reportData().Rows);

                    _.forEach(rows, function(row) {
                        if (row.subReportsRan) {
                            var subReports = ko.unwrap(row.subReportsRan);
                            _.forEach(subReports, function(subReport) {
                                if (subReport.ReportResult && subReport.ReportResult()) {
                                    if (!subReport.ReportResult().HasError() && (!subReport.ReportResult().ReportData || !subReport.ReportResult().ReportData())) {
                                        allReportsLoaded = false;
                                    }
                                } else {
                                    allReportsLoaded = false;
                                }
                            });
                        }
                    });
                }
            }

            return allReportsLoaded;
        }

        var checkInterval;
        var placeholdersReady = false;
        function resizeCharts() {
            $('.report-chart').each(function () { if (this._echart) this._echart.resize({ animation: { duration: 0 } }); });
        }
        function showReportWhenReady() {
            if (placeholdersReady && checkReportsLoaded()) {
                $('.report-inner').show();
                resizeCharts();
                if (checkInterval) {
                    clearInterval(checkInterval);
                }
            }
        }
        // FIX: load appSettings FIRST, then LoadReport
        vm.loadAppSettings().always(function () {
        vm.LoadReport(<%= Model.ReportId %>, true,'<%= Model.ReportSeries %>').done(function () {
            // Resolve the per-report header (chosen named header / custom / don't-use) not just the default.
            var headerLoaded = vm.initReportHeaderForRun ? vm.initReportHeaderForRun() : (vm.useReportHeader() ? vm.headerDesigner.init(true) : null);
            var footerLoaded = vm.useReportFooter() ? vm.footerDesigner.init(true) : null;

            // The header/footer html is fetched over ajax, so wait for it
            $.when(headerLoaded, footerLoaded).always(function () {
                try {
                    var userName = vm.currentUserName || vm.currentUserId || '';
                    var userRoles = vm.currentUserRole || '';
                    var locale = vm.resolveDateLocale ? vm.resolveDateLocale() : 'en-US';
                    var now = new Date();
                    var dateStr = now.toLocaleDateString(locale);
                    var timeStr = now.toLocaleTimeString(locale);
                    var nowStr = dateStr + ' ' + timeStr;
                    var reportName = (vm.ReportName && vm.ReportName()) ? vm.ReportName() : '';

                    function substitutePlaceholders(html) {
                        if (!html) return html;
                        return html
                            .replace(/\{current\.user\}/g, userName)
                            .replace(/\{CURRENTUSER\}/g, userName)
                            .replace(/\{current\.user\.roles\}/g, userRoles)
                            .replace(/\{CURRENTUSERROLES\}/g, userRoles)
                            .replace(/\{current\.datetime\}/g, nowStr)
                            .replace(/\{CURRENTDATETIME\}/g, nowStr)
                            .replace(/\{current\.date\}/g, dateStr)
                            .replace(/\{current\.time\}/g, timeStr)
                            .replace(/\{report\.name\}/g, reportName);
                    }
                    function substituteInDocPagePlaceholders(html) {
                        if (!html) return html;
                        return html
                            .replace(/\{page\.number\}/g, '1')
                            .replace(/\{page\.total\}/g, '1');
                    }

                    var $h = $('#report-header');
                    var $f = $('#report-footer');

                    function outerHtmlWithPlaceholders($el) {
                        if (!$el.length) return '';
                        var $clone = $el.clone();
                        $clone.html(substitutePlaceholders($el.html()));
                        return $clone.prop('outerHTML');
                    }
                    var rawHeaderHtml = outerHtmlWithPlaceholders($h);
                    var rawFooterHtml = outerHtmlWithPlaceholders($f);

                    if ($h.length) { $h.html(substituteInDocPagePlaceholders(substitutePlaceholders($h.html()))); }
                    if ($f.length) { $f.html(substituteInDocPagePlaceholders(substitutePlaceholders($f.html()))); }

                    window.reportHeaderHtml = rawHeaderHtml;
                    window.reportFooterHtml = rawFooterHtml;
                    window.reportHeaderIncludeOnEveryPage = vm.headerDesigner && vm.headerDesigner.IncludeOnEveryPage ? vm.headerDesigner.IncludeOnEveryPage() : false;
                    window.reportFooterIncludeOnEveryPage = vm.footerDesigner && vm.footerDesigner.IncludeOnEveryPage ? vm.footerDesigner.IncludeOnEveryPage() : false;

                    function measureHtmlHeightInches(html) {
                        if (!html) return 0;
                        var d = document.createElement('div');
                        d.style.position = 'absolute';
                        d.style.visibility = 'hidden';
                        d.style.left = '-99999px';
                        d.style.top = '0';
                        d.style.width = '7.5in';
                        d.innerHTML = html;
                        document.body.appendChild(d);
                        var px = d.offsetHeight;
                        d.parentNode.removeChild(d);
                        return px / 96.0;
                    }
                    window.reportHeaderHeightIn = $h.length ? measureHtmlHeightInches($h.html()) : 0;
                    window.reportFooterHeightIn = $f.length ? measureHtmlHeightInches($f.html()) : 0;
                } catch (e) { console.log('placeholder substitution failed', e); }
                placeholdersReady = true;
            });

            if (vm.useStoredProc()) {
                setTimeout(function(){
                    vm.printReport();
                }, 1000);
            } else {
                vm.printReport();
            }

            checkInterval = setInterval(showReportWhenReady, 500);

            // Safety net only. 
            setTimeout(function () {
                $('.report-inner').show();
                resizeCharts();
                if (checkInterval) {
                    clearInterval(checkInterval);
                }
            }, 15000);
        });
        });
        $(window).resize(function(){
            vm.DrawChart();
        });

        });
    </script>

    <script type="text/html" id="filter-details-summary">
        <!-- ko if: typeof ShowFilterDetails === 'function' && ShowFilterDetails() && typeof filterDetailsSummary === 'function' && filterDetailsSummary() -->
        <div style="border-left: 2px solid #adb5bd; padding-top: 4px; padding-left: 3px; padding-bottom: 4px; font-size: 0.8rem;">
            <i class="fa fa-filter"></i>
            <b>Filters:</b>
            <span data-bind="html: filterDetailsSummary()"></span>
        </div>
        <!-- /ko -->
    </script>

    <script type="text/html" id="fly-filter-template">
        <div data-bind="visible: FlyFilters().length>0" style="padding-left: 30px; padding-right: 30px; padding-top: 20px">
            <b>Filters</b>
            <div class="">
                <!-- ko foreach: FlyFilters -->
                <div class="row">
                    <div class="col-sm-5 col-xs-4">
                        <div data-bind="with: Field">
                            <div data-bind="if: $parent.Apply">
                                <label>
                                    <span data-bind="text: selectedFilterName"></span>
                                </label>
                            </div>
                        </div>
                    </div>
                    <div data-bind="with: Field" class="col-sm-2 col-xs-3">
                        <div class="form-group" data-bind="if: $parent.Apply">
                            <span data-bind="text: $parent.Operator"></span>
                        </div>
                    </div>
                    <div data-bind="with: Field" class="col-sm-5 col-xs-5">
                        <div data-bind="if: $parent.Apply">
                            <div data-bind="template: 'report-filter', data: $data"></div>
                        </div>
                    </div>
                </div>
                <!-- /ko -->
            </div>
        </div>
    </script>


    <script type="text/html" id="report-filter">
        <div class="form-group">
            <!-- ko if: !hasForeignKey-->
            <!-- ko if: fieldType=='DateTime'-->
            <!-- ko if: ['=','>','<','>=','<=', 'not equal'].indexOf($parent.Operator()) != -1 -->
            <span data-bind="text: $parent.Value"></span>
            <!-- /ko -->
            <!-- ko if: ['between'].indexOf($parent.Operator()) != -1 -->
            From &nbsp;
            <span data-bind="text: $parent.Value"></span>
            to &nbsp;
            <span data-bind="text: $parent.Value2"></span>
            <!-- /ko -->
            <!-- ko if: ['range'].indexOf($parent.Operator()) != -1 -->
            <span data-bind="text: $parent.Value"></span>
            <div data-bind="if: $parent.Value().indexOf('Today +') >= 0 || $parent.Value().indexOf('Today -') >= 0">
                <span type="number" style="width: 80px;" data-bind="text: $parent.Value2"></span><span> days</span>
            </div>
            <!-- /ko -->
            <!-- /ko -->
            <!-- ko if: ['Int','Money','Float','Double'].indexOf(fieldType) != -1 -->
            <!-- ko if: ['=','>','<','>=','<=', 'not equal'].indexOf($parent.Operator()) != -1 && ['is blank', 'is not blank', 'is null', 'is not null'].indexOf($parent.Operator()) == -1 -->
            <span type="number" data-bind="text: $parent.Value, disable: $parent.Operator() == 'is default'"></span>
            <!-- /ko -->
            <!-- ko if: ['between'].indexOf($parent.Operator()) != -1 -->
            From &nbsp;
            <span type="number" data-bind="text: $parent.Value"></span>
            to &nbsp;
            <span type="number" data-bind="text: $parent.Value2"></span>
            <!-- /ko -->
            <!-- /ko -->
            <!-- ko if: fieldType=='Boolean' && ['is blank', 'is not blank', 'is null', 'is not null'].indexOf($parent.Operator()) == -1 -->
            <span data-bind="text: $parent.Value== '0' ? 'No' : 'Yes'">
            </span>
            <!-- /ko -->
            <!-- ko if: ['Int','Money','Float','Double','Date','DateTime','Boolean'].indexOf(fieldType) == -1 && ['is blank', 'is not blank', 'is null', 'is not null'].indexOf($parent.Operator()) == -1 -->
            <span type="text" data-bind="text: $parent.Value, disable: $parent.Operator() == 'is default'"></span>
            <!-- /ko -->
            <!-- /ko -->
            <!-- ko if: hasForeignKey && $parent.Operator() != 'all' -->
            <!-- ko if: hasForeignParentKey && $parent.showParentFilter() -->
            <span data-bind="text: $parent.ParentIn"></span>
            <!-- /ko -->
            <!-- ko if: $parent.Operator()=='='-->
            <span data-bind="text: $parent.Value"></span>
            <!-- /ko -->
            <!-- ko if: $parent.Operator()=='in' || $parent.Operator()=='not in'-->
            <span data-bind="text: $parent.ValueIn"></span>
            <!-- /ko -->
            <!-- /ko -->
        </div>
    </script>
</body>
</html>