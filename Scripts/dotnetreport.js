/// dotnet Report Builder view model v6.2.4
/// License must be purchased for commercial use
/// 2025 (c) www.dotnetreport.com

function sanitizeLinkHref(url) {
	var s = (url == null ? '' : String(url)).trim();
	if (/^(javascript|data|vbscript):/i.test(s.replace(/[\u0000-\u0020]+/g, ''))) return '#';
	return s
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

function formulaFieldViewModel(args) {
	args = args || {};
	var self = this;

	self.tableId = ko.observable(args.tableId);
	self.fieldId = ko.observable(args.fieldId);
	self.uiId = generateUniqueId();
	self.isParenthesesStart = ko.observable(args.isParenthesesStart);
	self.isParenthesesEnd = ko.observable(args.isParenthesesEnd);
	self.formulaOperation = ko.observable(args.formulaOperation);
	self.isConstantValue = ko.observable(!!args.constantValue);
	self.constantValue = ko.observable(args.constantValue);
	self.parameterId = ko.observable(args.parameterId);
}

function linkFieldViewModel(args, options, adminMode, savedReports, allFolders, parentViewModel, parentField) {
	args = args || {};
	var self = this;

	var init = true;
	self.linkTypes = ['Report', 'URL'];
	self.selectedLinkType = ko.observable(args.LinksToReport ? 'Report' : 'URL');
	self.allFields = ko.observableArray([]);
	self.LinksToReport = ko.observable(args.LinksToReport || false);
	self.LinkedToReportId = ko.observable();
	self.LinkedReportName = ko.computed(function () {
		var reportId = self.LinkedToReportId();
		if (reportId && savedReports) {
			var report = _.find(savedReports(), { reportId: reportId });
			return report ? report.reportName : '';
		}
		return '';
	});
	self.LinkedReportFolderName = ko.computed(function () {
		var reportId = self.LinkedToReportId();
		if (reportId && savedReports && allFolders) {
			var folders = typeof allFolders === 'function' ? allFolders() : allFolders;
			var report = _.find(savedReports(), function (r) { return r.reportId == reportId; });
			if (report) {
				var folder = _.find(folders, function (f) { return f.Id == report.folderId; });
				return folder ? folder.FolderName : null;
			}
		}
		return args.LinkedReportFolderName || null;
	});

	self.savedReportsWithFolder = ko.computed(function () {
		if (!savedReports) return [];
		var folders = allFolders ? (typeof allFolders === 'function' ? allFolders() : allFolders) : [];
		return _.map(savedReports(), function (r) {
			var folder = _.find(folders, function (f) { return f.Id == r.folderId; });
			return _.assign({}, r, { folderName: folder ? folder.FolderName : '' });
		});
	});

	self.SendAsFilterParameter = ko.observable(args.SendAsFilterParameter || false);
	self.SelectedFilterId = ko.observable(args.SelectedFilterId);

	self.SelectedFilterTableName = ko.computed(function () {
		var filterId = self.SelectedFilterId();
		if (filterId != null) {
			var field = _.find(self.allFields(), function (f) { return f.fieldId == filterId; });
			if (field) return field.tableName || null;
		}
		return args.SelectedFilterTableName || null;
	});

	self.SelectedFilterFieldName = ko.computed(function () {
		var filterId = self.SelectedFilterId();
		if (filterId != null) {
			var field = _.find(self.allFields(), function (f) { return f.fieldId == filterId; });
			if (field) return field.fieldName || null;
		}
		return args.SelectedFilterFieldName || null;
	});

	self.isSubReportOnly = ko.computed(function () {
		var reportId = self.LinkedToReportId();
		if (reportId && savedReports) {
			var report = _.find(savedReports(), { reportId: reportId });
			return report && report.isSubReportOnly ? report.isSubReportOnly() : false;
		}
		return false;
	});

	self.toggleLinkedReportSubReportOnly = function () {
		var reportId = self.LinkedToReportId();
		if (!reportId) return;
		var report = _.find(savedReports(), { reportId: reportId });
		if (!report || !report.isSubReportOnly) return;
		var newVal = !report.isSubReportOnly();
		ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/UpdateSubReportOnly",
				model: JSON.stringify({
					reportId: reportId,
					isSubReportOnly: newVal
				})
			}
		}).done(function () {
			report.isSubReportOnly(newVal);
			toastr.success(newVal ? 'Report marked as sub report only' : 'Report is now a regular report');
		});
	};

	self.createNewLinkedReport = function () {
		bootbox.prompt({
			title: 'Create New Linked Report',
			message: 'Enter a name for the new report',
			callback: function (reportName) {
				if (!reportName || !reportName.trim()) return;
				reportName = reportName.trim();
				self._createLinkedReport(reportName);
			}
		});
	};

	self._createLinkedReport = function (reportName) {

		var folders = allFolders ? (typeof allFolders === 'function' ? allFolders() : allFolders) : [];
		var folderId = folders.length > 0 ? folders[0].Id : 1;

		var minimalReport = {
			ReportID: 0,
			ReportName: reportName,
			ReportDescription: '',
			FolderID: folderId,
			SelectedFieldIDs: [],
			Filters: [],
			Series: [],
			IncludeSubTotals: false,
			EditFiltersOnReport: false,
			ShowUniqueRecords: false,
			ReportSettings: '{}',
			IsAggregateReport: false,
			ShowDataWithGraph: false,
			ShowOnDashboard: false,
			SortBy: null,
			SortDesc: false,
			SelectedSorts: [],
			ReportType: 'List',
			UseStoredProc: false,
			StoredProcId: null,
			GroupFunctionList: [],
			OnlyTop: null,
			IsSubReportOnly: true
		};

		ajaxcall({
			type: 'POST',
			url: options.runReportApiUrl,
			data: JSON.stringify({
				method: "/ReportApi/RunReport",
				SaveReport: true,
				ReportJson: JSON.stringify(minimalReport),
				adminMode: adminMode(),
				SubTotalMode: false
			})
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			if (result.reportId) {
				var newReport = {
					reportId: result.reportId,
					folderId: folderId,
					folderName: folders.length > 0 ? folders[0].FolderName : '',
					reportName: reportName,
					reportDescription: '',
					reportType: 'List',
					canEdit: true,
					canDelete: true,
					isSubReportOnly: ko.observable(true),
					isSelected: ko.observable(false),
					message: ''
				};
				savedReports.push(newReport);

				// Auto-configure the link field
				self.LinkedToReportId(result.reportId);
				self.SendAsFilterParameter(true);

				// Save the link on the parent field and close link modal
				if (parentField) {
					parentField.linkField(true);
					if (options.linkModal) options.linkModal.modal('hide');
				}

				// Save the parent report with the new link, then open the sub report for editing
				if (parentViewModel && parentViewModel.ReportID()) {
					parentViewModel.editSubReport({ reportId: result.reportId });
				} else {
					toastr.success('Report created and linked');
				}
			}
		}).fail(function () {
			toastr.error('Failed to create new report');
		});
	};

	self.editLinkedReport = function () {
		var reportId = self.LinkedToReportId();
		if (!reportId || !parentViewModel) return;
		if (options.linkModal) options.linkModal.modal('hide');
		parentViewModel.editSubReport({ reportId: reportId });
	};

	self.LinkToUrl = ko.observable(args.LinkToUrl);
	self.SendAsQueryParameter = ko.observable(args.SendAsQueryParameter || false);
	self.QueryParameterName = ko.observable(args.QueryParameterName);

	self.toJs = function () {
		return {
			LinksToReport: self.LinksToReport(),
			LinkedToReportId: self.LinkedToReportId(),
			LinkedReportName: self.LinkedReportName(),
			LinkedReportFolderName: self.LinkedReportFolderName(),
			SendAsFilterParameter: self.SendAsFilterParameter(),
			SelectedFilterId: self.SelectedFilterId(),
			SelectedFilterTableName: self.SelectedFilterTableName(),
			SelectedFilterFieldName: self.SelectedFilterFieldName(),
			LinkToUrl: self.LinkToUrl(),
			SendAsQueryParameter: self.SendAsQueryParameter(),
			QueryParameterName: self.QueryParameterName()
		}
	}

	self.selectedLinkType.subscribe(function () {
		self.LinksToReport(self.selectedLinkType() == 'Report');
	});

	self.LinkedToReportId.subscribe(function (reportId) {
		if (reportId) {
			return ajaxcall({
				url: options.apiUrl,
				data: {
					method: "/ReportApi/LoadReport",
					model: JSON.stringify({
						reportId: reportId,
						adminMode: adminMode()
					})
				}
			}).done(function (report) {
				if (report.d) { report = report.d; }
				if (report.result) { report = report.result; }
				if (report.UseStoredProc) {
					self.allFields(_.map(report.SelectedParameters, function (x) {
						return {
							fieldId: x.ParameterId,
							fieldName: x.ParameterName,
							uiId: generateUniqueId()
						}
					}));
				}
				else {
					self.allFields(report.SelectedFields);
				}

				if (init && self.LinksToReport()) {
					self.SelectedFilterId(args.SelectedFilterId);
					init = false;
				}
			});
		}
	});

	if (self.LinksToReport())
		self.LinkedToReportId(args.LinkedToReportId);

	// ui-validation
	self.isInputValid = function (ctl) {
		// first check for custom validation
		if ($(ctl).attr("data-notempty") != null) {
			if ($(ctl).children("option").length == 0)
				return false;
		}

		// next try html5 validation if availble
		if (ctl.validity) {
			return ctl.validity.valid;
		}

		// finally just check for required attr
		if ($(ctl).attr("required") != null && $(ctl).val() == "")
			return false;

		return true;
	};

	self.validateLink = function () {
		if (options.linkModal == null) return;
		var curInputs = options.linkModal.find("input,select"),
			isValid = true;

		$(".needs-validation").removeClass("was-validated");
		for (var i = 0; i < curInputs.length; i++) {
			$(curInputs[i]).removeClass("is-invalid");
			if (!self.isInputValid(curInputs[i])) {
				isValid = false;
				$(".needs-validation").addClass("was-validated");
				$(curInputs[i]).addClass("is-invalid");
			}
		}

		return isValid;
	};

	self.clear = function () {
		self.LinksToReport(true);
		self.selectedLinkType('Report');
		self.LinkedToReportId(null);
		self.SendAsFilterParameter(false);
		self.SelectedFilterId(null);
		self.LinkToUrl = ko.observable(null);
		self.SendAsQueryParameter(false);
		self.QueryParameterName(null);
	}
}

// Imports linked reports before the reports that use them, so those can link to the imported copies.
function importReportsInOrder(reports, importOne) {
	var copies = {};
	var links = function (data) {
		return _.filter(_.map(data && data.GroupFunctionList, 'LinkFieldItem'), function (l) { return l && l.LinksToReport && l.LinkedToReportId; });
	};
	var remaining = _.map(reports, function (r) { return { id: r.reportId || (r.data && r.data.ReportID), report: r }; });

	var useCopies = function (data) {
		_.forEach(links(data), function (l) {
			var copy = copies[l.LinkedToReportId];
			if (!copy) return;
			// the Api finds the linked report by its name and folder
			l.LinkedToReportId = copy.reportId;
			l.LinkedReportName = copy.reportName;
			l.LinkedReportFolderName = copy.folderName;
		});
		if (!data || typeof data.ReportSettings !== 'string' || !data.ReportSettings) return;
		var settings;
		try { settings = JSON.parse(data.ReportSettings); } catch (e) { return; }
		var changed = _.filter(settings && settings.subReports, function (s) { return copies[s.reportId]; });
		_.forEach(changed, function (s) { s.reportId = copies[s.reportId].reportId; });
		if (changed.length) data.ReportSettings = JSON.stringify(settings);
	};

	var next = function () {
		if (!remaining.length) return $.Deferred().resolve().promise();
		var ready = _.reject(remaining, function (x) {
			return _.some(links(x.report.data), function (l) {
				return _.some(remaining, function (y) { return y !== x && y.id && y.id == l.LinkedToReportId; });
			});
		});
		if (!ready.length) ready = remaining; // reports that link to each other
		remaining = _.difference(remaining, ready);
		return $.when.apply($, _.map(ready, function (x) {
			useCopies(x.report.data);
			return $.when(importOne(x.report)).then(function (copy) {
				if (copy && copy.reportId && x.id) copies[x.id] = copy;
			}, function () { return $.Deferred().resolve(); });
		})).then(next);
	};
	return next();
}

function scheduleBuilder(userId, getTimeZonesUrl,appSettings, apiUrl, previewEmailListUrl) {
	var self = this;

	self.options = ['day', 'week', 'month', 'year', 'once', 'hour'];
	self.timezonOption = ko.observableArray([]);
	self.selectedTimezone = ko.observable(); 
	self.showAtTime = ko.observable(true);
	self.showDays = ko.observable(false);
	self.showMonths = ko.observable(false);
	self.showDates = ko.observable(false);

	self.selectedOption = ko.observable('day');
	self.selectedDays = ko.observableArray([]);
	self.selectedMonths = ko.observableArray([]);
	self.selectedDates = ko.observableArray([]);
	self.selectedHour = ko.observable('12');
	self.selectedMinute = ko.observable('00');
	self.selectedAmPm = ko.observable('PM');
	self.selectedDate = ko.observable();
	var lastDay = 'Last day of the month';

	self.days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
	self.months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
	self.dates = [];
	self.hours = [];
	self.minutes = ['00', '15', '30', '45'];
	for (var i = 1; i <= 31; i++) { self.dates.push(i); }
	for (var i = 1; i <= 12; i++) { self.hours.push(i); }
	self.dates.push(lastDay);

	self.hasSchedule = ko.observable(false);
	self.emailTo = ko.observable('');
	self.emailQueryId = ko.observable(0);
	self.emailQueries = ko.observableArray([]);
	self.useEmailQuery = ko.observable(false);
	self.useEmailQuery.subscribe(function (v) {
		if (!v) { self.emailQueryId(0); return; }
		if (!self.emailQueries().length) self.loadEmailQueries();
	});
	self.previewRecipients = function () {
		if (!self.emailQueryId() || !previewEmailListUrl) return;
		ajaxcall({
			url: previewEmailListUrl,
			type: 'GET',
			data: { id: self.emailQueryId() }
		}).done(function (x) {
			if (x.d) x = x.d;
			if (!x || !x.success) { toastr.error((x && x.message) || 'Could not load the Email List'); return; }
			if (!x.total) { bootbox.alert('This Email List returned no email addresses.'); return; }
			var rows = x.emails.map(function (e) { return '<div>' + $('<div>').text(e).html() + '</div>'; }).join('');
			var more = x.total > x.emails.length ? '<div class="text-muted mt-2">Showing ' + x.emails.length + ' of ' + x.total + '</div>' : '';
			bootbox.alert({
				title: x.total + ' recipient' + (x.total === 1 ? '' : 's'),
				message: '<div style="max-height:320px;overflow:auto;">' + rows + '</div>' + more
			});
		});
	};

	self.emailToDisplay = function (row) {
		var id = row ? (row.EmailQueryId || 0) : 0;
		if (!id) return (row && row.EmailTo) || '';
		var match = _.find(self.emailQueries(), { id: id });
		return match ? match.name : 'Email List';
	};

	self.loadEmailQueries = function () {
		if (!apiUrl) return;
		ajaxcall({
			url: apiUrl,
			noBlocking: true,
			data: { method: '/ReportApi/GetDataDrivenQueries', model: JSON.stringify({ includeGlobal: true, queryType: 'EmailList' }) }
		}).done(function (x) {
			if (x.d) x = x.d;
			if (x.result) x = x.result;
			self.emailQueries(x.queries || []);
		});
	};
	self.loadEmailQueries();
	self.scheduleId = ko.observable(0);
	self.dataFilters = ko.observable('');
	self.filters = ko.observable('');
	self.filterDetails = ko.observable('');

	self.hasScheduleStart = ko.observable(false);
	self.hasScheduleEnd = ko.observable(false);
	self.scheduleStart = ko.observable();
	self.scheduleEnd = ko.observable();
	self.format = ko.observable('');
	self.onFormatChange = function (data, event) {
		const selectedValue = event.target.value;
		if (appSettings.showPageSize) {
			if (selectedValue === 'PDF') {
				$('#pdfOptionsScheduleModal').modal('show');
			}
			else if (selectedValue === 'WORD') {
				$('#wordOptionsScheduleModal').modal('show');
			}
		}
	};
	self.selectedPageSize = ko.observable();
	self.selectedPageOrientation = ko.observable();
	self.PdfPage = new PdfPageViewModel();
	self.WordPage = new WordPageViewModel();
	self.selectedOption.subscribe(function (newValue) {
		self.selectedDays([]);
		self.selectedMonths([]);
		self.selectedDates([]);
		switch (newValue) {
			case 'once':
			case 'day':
				self.showDays(false);
				self.showDates(false);
				self.showMonths(false);
				self.showAtTime(true);
				break;
			case 'week':
				self.showDays(true);
				self.showDates(false);
				self.showMonths(false);
				self.showAtTime(true);
				break;
			case 'month':
				self.showDays(false);
				self.showDates(true);
				self.showMonths(false);
				self.showAtTime(true);
				break;
			case 'year':
				self.showDays(false);
				self.showDates(true);
				self.showMonths(true);
				self.showAtTime(true);
				break;
			case 'hour':
				self.showDays(false);
				self.showDates(false);
				self.showMonths(false);
				self.showAtTime(false);
		}
	});

	self.getTimezones = function () {
		ajaxcall({
			url: getTimeZonesUrl || '/api/DotNetReportApi/GetAllTimezones',
			noBlocking: true,
			type: 'GET'
		}).done(function (timezonesData) {
			if (timezonesData.d) timezonesData = timezonesData.d;
			self.timezonOption = ko.observableArray(Object.keys(timezonesData).map(function (key) {
				return { displayName: key, timeZoneId: timezonesData[key] };
			}));

		});
	};

	if (getTimeZonesUrl !== false) self.getTimezones();
	self.getPageOption = function (format) {
		if (appSettings.showPageSize) {
			let context = null;
			switch (format) {
				case "PDF":
					context = ko.contextFor(document.getElementById('pdfOptionsScheduleModal'))?.$data?.PdfPage
						|| ko.contextFor(document.getElementById('pdfOptionsScheduleModal'))?.$data?.dashboard?.PdfPage;
					break;
				case "WORD":
					context = ko.contextFor(document.getElementById('wordOptionsScheduleModal'))?.$data?.WordPage
						|| ko.contextFor(document.getElementById('wordOptionsScheduleModal'))?.$data?.dashboard?.WordPage;
					break;
				default:
					return null;
			}
			if (context) {
				return {
					size: context.isSaved() ? (context.selectedPageSize() || null) : self.selectedPageSize() ,
					orientation: context.isSaved() ? (context.selectedPageOrientation() || null) : self.selectedPageOrientation()
				};
			}
			return null;
		}
		return null;
	};
	self.toJs = function () {
		return self.hasSchedule() ? {
			Id: self.scheduleId() || 0,
			DataFilters: self.dataFilters() || '',
			Filters: self.filters() || '',
			SelectedOption: self.selectedOption(),
			SelectedDays: self.selectedDays().join(","),
			SelectedMonths: self.selectedMonths().join(","),
			SelectedDates: self.selectedOption() == 'once' ? self.selectedDate() : self.selectedDates().join(","),
			SelectedHour: (self.selectedHour() || '12').toString(),
			SelectedMinute: self.selectedMinute(),
			SelectedAmPm: self.selectedAmPm(),
			EmailTo: self.emailTo(),
			EmailQueryId: self.useEmailQuery() ? (self.emailQueryId() || null) : null,
			UseEmailQuery: self.useEmailQuery(),
			UserId: userId,
			ScheduleStart: self.hasScheduleStart() && self.selectedOption() != 'once' ? self.scheduleStart() : '',
			ScheduleEnd: self.hasScheduleEnd() && self.selectedOption() != 'once' ? self.scheduleEnd() : '',
			Format: JSON.stringify({
				exportFormat: self.format(),
				size: self.getPageOption(self.format())?.size || null,
				orientation: self.getPageOption(self.format())?.orientation || null
			}),
			TimeZone: self.selectedTimezone()
		} : null;
	};

	self.fromJs = function (data) {
		self.hasSchedule(data ? true : false);
		data = data || {
			SelectedOption: 'day',
			SelectedDays: '',
			SelectedMonths: '',
			SelectedDates: ''
		};

		self.scheduleId(data.Id || 0);
		self.dataFilters(data.DataFilters || '');
		self.filters(data.Filters || '');
		self.selectedOption(data.SelectedOption);
		self.selectedDays((data.SelectedDays || '').split(','));
		self.selectedMonths((data.SelectedMonths || '').split(','));

		if (self.selectedOption() == 'once') {
			self.selectedDate(data.SelectedDates);
		}
		else if (data.SelectedDates == lastDay) {
			self.selectedDates([data.SelectedDates]);
		} else {
			self.selectedDates(_.filter(_.map((data.SelectedDates || '').split(','), function (x) { return parseInt(x); }), function (x) { return !isNaN(x); }));
		}
		self.selectedHour(data.SelectedHour || '12');
		self.selectedMinute(data.SelectedMinute || '00');
		self.selectedAmPm(data.SelectedAmPm || 'PM');
		self.emailTo(data.EmailTo || '');
		self.emailQueryId(data.EmailQueryId || 0);
		self.useEmailQuery((data.EmailQueryId || 0) > 0);
		self.loadEmailQueries();
		self.scheduleStart(data.ScheduleStart ? new Date(data.ScheduleStart.match(/\d+/)[0] * 1) : '');
		self.scheduleEnd(data.ScheduleEnd ? new Date(data.ScheduleEnd.match(/\d+/)[0] * 1) : '');
		self.hasScheduleStart(data.ScheduleStart ? true : false);
		self.hasScheduleEnd(data.ScheduleEnd ? true : false);
		self.selectedTimezone(data.Timezone);
		try {
			let formatData = typeof data.Format === "string" ? JSON.parse(data.Format) : data.Format;
			if (typeof formatData === "object") {
				self.format(formatData.exportFormat || "");
				self.selectedPageSize(formatData.size || null);
				self.selectedPageOrientation(formatData.orientation || null);
			} else {
				self.format(data.Format);
			}
		} catch (e) {
			self.format(data.Format);
		}
	}

	self.clear = function () {
		self.fromJs(null);
	}
}
function presetScheduleOnce(sb, ext) {
	var when = new Date(Date.now() + 15 * 60000);
	var mins = Math.ceil(when.getMinutes() / 15) * 15;
	when.setMinutes(mins, 0, 0);
	var hour = when.getHours();
	sb.hasSchedule(true);
	sb.selectedOption('once');
	sb.selectedDate(when.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' }));
	sb.selectedHour(String(hour % 12 === 0 ? 12 : hour % 12));
	sb.selectedMinute(('0' + when.getMinutes()).slice(-2));
	sb.selectedAmPm(hour < 12 ? 'AM' : 'PM');
	sb.format({ xlsx: 'EXCEL', csv: 'CSV', pdf: 'PDF', docx: 'WORD' }[ext] || 'EXCEL');
}

function PdfPageViewModel(appSettings, downloadPdf, downloadPdfAlt) {
	var self = this;
	self.isSaved = ko.observable(false);
	self.availablePageSizes = ko.observableArray([
		{ label: 'Letter (8.5 x 11 in)', value: 'Letter', width: 216, height: 279, bgstyle: '#d9d2e9;' },
		{ label: 'Legal (8.5 x 14 in)', value: 'Legal', width: 216, height: 356, bgstyle: '#cfe2f3;' },
		{ label: 'A4 (8.27 x 11.7 in)', value: 'A4', width: 210, height: 297, bgstyle: '#f9f9f9;' },
		{ label: 'A1 (23.4 x 33.1 in)', value: 'A1', width: 594, height: 841, bgstyle: '#fff2cc;' },
		{ label: 'A2 (16.5 x 23.4 in)', value: 'A2', width: 420, height: 594, bgstyle: '#d9ead3;' },
		{ label: 'A3 (11.7 × 16.5 in)', value: 'A3', width: 297, height: 420, bgstyle: '#d0e0e3;' },
		{ label: 'Tabloid (11 × 17 in)', value: 'Tabloid', width: 279, height: 432, bgstyle: '#ead1dc;' },
		// no page size, the export widens the page to fit the columns
		{ label: 'Auto (fit to report width)', value: '', bgstyle: '#f5f5f5;' }
	]);
	self.availablePageOrientation = ko.observableArray([
		{ label: 'Portrait', value: 'PORTRAIT'},
		{ label: 'Landscape', value: 'LANDSCAPE'}
	]);
	self.selectedPageSize = ko.observable("Letter");
	self.selectedPageOrientation = ko.observable("PORTRAIT");
	self.selectedPageLabel = ko.pureComputed(function () {
		const page = self.availablePageSizes().find(p => p.value === self.selectedPageSize());
		return page ? page.label : '';
	});
	self.selectedPageDimension = ko.pureComputed(function () {
		const page = self.availablePageSizes().find(p => p.value === self.selectedPageSize());
		return page && page.width ? `${page.width}mm x ${page.height}mm` : '';
	});
	self.selectedWidth = ko.pureComputed(function () {
		const page = self.availablePageSizes().find(p => p.value === self.selectedPageSize());
		if (!page || !page.width) return '100px';
		if (self.selectedPageOrientation() === "LANDSCAPE") {
			return (page.height / 3) + 'px';
		}
		return (page.width / 3) + 'px';
	});
	self.selectedHeight = ko.pureComputed(function () {
		const page = self.availablePageSizes().find(p => p.value === self.selectedPageSize());
		if (!page || !page.width) return '150px';

		if (self.selectedPageOrientation() === "LANDSCAPE") {
			return (page.width / 3) + 'px';
		}
		return (page.height / 3) + 'px';
	});
	self.selectedBackgroundStyle = ko.pureComputed(function () {
		const page = self.availablePageSizes().find(p => p.value === self.selectedPageSize());
		return page ? page.bgstyle : '#f5f5f5';
	});
	self.isDebug = false;
	self.isExpanded = false;
	self.download = function () {
		const selectedSize = self.selectedPageSize();
		const selectedOrientation = self.selectedPageOrientation();
		const expand = self.isExpanded === true;
		self.isExpanded = false;
		if (ko.unwrap(appSettings?.useAltPdf)) {
			downloadPdfAlt(selectedSize, selectedOrientation, expand);
		} else {
			downloadPdf(self.isDebug, selectedSize, selectedOrientation);
		}
	};
	self.save = function () {
        self.isSaved(true);
		return {
			size: self.selectedPageSize(),
			orientation: self.selectedPageOrientation()
		};
	};
}
function WordPageViewModel(downloadWord) {
	var self = this;
	self.isSaved = ko.observable(false);
	self.availablePageSizes = ko.observableArray([
		{ label: 'Letter (8.5 x 11 in)', value: 'Letter', width: 216, height: 279, bgstyle: '#d9d2e9;' },
		{ label: 'A4 (8.27 x 11.7 in)', value: 'A4', width: 210, height: 297, bgstyle: '#f9f9f9;' },
		{ label: 'A3 (11.7 × 16.5 in)', value: 'A3', width: 297, height: 420, bgstyle: '#d0e0e3;' },
		{ label: 'Legal (8.5 x 14 in)', value: 'Legal', width: 216, height: 356, bgstyle: '#cfe2f3;' },
		{ label: 'Tabloid (11 × 17 in)', value: 'Tabloid', width: 279, height: 432, bgstyle: '#ead1dc;' }
	]);
	self.availablePageOrientation = ko.observableArray([
		{ label: 'Portrait', value: 'PORTRAIT' },
		{ label: 'Landscape', value: 'LANDSCAPE' }
	]);
	self.selectedPageSize = ko.observable("");
	self.selectedPageOrientation = ko.observable("PORTRAIT");
	self.selectedPageLabel = ko.pureComputed(function () {
		const page = self.availablePageSizes().find(p => p.value === self.selectedPageSize());
		return page ? page.label : '';
	});
	self.selectedPageDimension = ko.pureComputed(function () {
		const page = self.availablePageSizes().find(p => p.value === self.selectedPageSize());
		return page ? `${page.width}mm x ${page.height}mm` : '';
	});
	self.selectedWidth = ko.pureComputed(function () {
		const page = self.availablePageSizes().find(p => p.value === self.selectedPageSize());
		if (!page) return '100px';
		if (self.selectedPageOrientation() === "LANDSCAPE") {
			return (page.height / 3) + 'px';
		}
		return (page.width / 3) + 'px';
	});
	self.selectedHeight = ko.pureComputed(function () {
		const page = self.availablePageSizes().find(p => p.value === self.selectedPageSize());
		if (!page) return '150px';

		if (self.selectedPageOrientation() === "LANDSCAPE") {
			return (page.width / 3) + 'px';
		}
		return (page.height / 3) + 'px';
	});
	self.selectedBackgroundStyle = ko.pureComputed(function () {
		const page = self.availablePageSizes().find(p => p.value === self.selectedPageSize());
		return page ? page.bgstyle : '#f5f5f5';
	});
	self.download = function () {
		const selectedSize = self.selectedPageSize();
		const selectedOrientation = self.selectedPageOrientation();
		downloadWord(selectedSize, selectedOrientation);
	};
	self.save = function () {
		self.isSaved(true);
		return {
			size: self.selectedPageSize(),
			orientation: self.selectedPageOrientation()
		};
	}
}

function DesignerViewModel() {
	var self = this;
	self.activePanel = ko.observable('');
	self.exclusivePanels = ['sortPanel', 'customFieldPanel', 'customFunctionPanel', 'jsonFieldsPanel', 'settingsPanel', 'accessPanel', 'htmlPanel', 'subReportsPanel', 'htmlReportPanel', 'schedulePanel'];

	self.togglePanel = function (panelId) {
		if (self.activePanel() === panelId) {
			self.activePanel('');
		} else {
			self.activePanel(panelId);
		}
	};

	self.openPanel = function (panelId) {
		self.activePanel(panelId);
	}

	self.isCollapsed = function (panelId) {
		
		return self.activePanel() !== panelId;
	};
}

var drDateSlicerChoices = ['Today', 'Yesterday', 'This Week', 'Last Week', 'This Month', 'Last Month', 'Last 30 Days', 'This Year', 'Last Year', 'This Week To Date', 'This Month To Date', 'This Year To Date'];
var drDateSlicerDefaults = ['This Month', 'Last Month', 'Last 30 Days', 'This Year', 'Last Year'];
var drGroupSlicerChoices = ['Group by Day', 'Group by Week', 'Group by Month', 'Group by Year', 'Group by Month/Year'];
var drGroupSlicerDefaults = ['Group by Day', 'Group by Week', 'Group by Month', 'Group by Year'];
var drSlicerMax = 5;

function drClearValueOnOperatorChange(filter) {
	var kind = function (op) {
		if (op === 'range') return 'range';
		if (op === 'in' || op === 'not in') return 'list';
		return 'value';
	};
	var previous = filter.Operator();
	filter.Operator.subscribe(function (op) {
		var changed = kind(op) !== kind(previous);
		previous = op;
		if (!changed) return;
		filter.Value(null);
		if (filter.Value2) filter.Value2(null);
		if (filter.fmtValue) filter.fmtValue(null);
		if (filter.fmtValue2) filter.fmtValue2(null);
		if (filter.ValueIn) filter.ValueIn([]);
	});
}

function drFilterSummary(filter) {
	filter.fieldText = function () {
		var f = filter.Field();
		return f ? (ko.unwrap(f.selectedFieldName) || f.fieldName) : 'Choose a field';
	};
	filter.operatorText = function () {
		var op = filter.Operator() || '';
		return op === 'range' ? 'is' : op;
	};
	filter.hasValue = function () {
		var op = filter.Operator() || '';
		if (/blank|null|^all$|^none$|default/.test(op)) return true;
		if (op === 'in' || op === 'not in') return filter.ValueIn().length > 0 || !!filter.Value();
		if (op === 'between') return !!filter.Value() && !!filter.Value2();
		return filter.Value() != null && filter.Value() !== '';
	};
	filter.valueText = function () {
		var op = filter.Operator() || '';
		if (/blank|null|^all$|^none$/.test(op)) return '';
		if (op === 'in' || op === 'not in') {
			var vals = filter.ValueIn();
			if (!vals.length) return filter.Value() || 'not set';
			var list = filter.LookupList ? ko.unwrap(filter.LookupList) || [] : [];
			var texts = _.map(vals, function (v) {
				var hit = _.find(list, function (x) { return String(x.id) === String(v); });
				return hit ? hit.text : v;
			});
			return texts.length > 3 ? texts.slice(0, 3).join(', ') + ' +' + (texts.length - 3) + ' more' : texts.join(', ');
		}
		if (op === 'between') return (filter.Value() || '?') + ' and ' + (filter.Value2() || '?');
		if (op === 'range' && /Today [+-]/.test(filter.Value() || '')) return filter.Value() + ' ' + (filter.Value2() || '?') + ' days';
		if (filter.Value() == null || filter.Value() === '') return 'not set';
		var options = filter.LookupList ? ko.unwrap(filter.LookupList) || [] : [];
		var match = _.find(options, function (x) { return String(x.id) === String(filter.Value()); });
		return match ? match.text : filter.Value();
	};
}

function drOutsideClick(isOutside, close) {
	var outside = false;
	var down = function (event) { outside = isOutside(event); };
	var click = function () {
		if (!outside) return;
		outside = false;
		close();
	};
	return function (on) {
		var change = on ? 'addEventListener' : 'removeEventListener';
		outside = false;
		document[change]('mousedown', down, true);
		document[change]('click', click, true);
	};
}

function drFlyPill(filter, reportVm) {
	if (!filter.uiId) filter.uiId = generateUniqueId();
	if (!filter.valueText) drFilterSummary(filter);
	filter.flyEditing = ko.observable(false);
	var flySnapshot = null, flyRunner = null;
	var flyState = function () {
		return JSON.stringify([filter.Operator(), filter.Value(), filter.Value2(), filter.ValueIn(), filter.Apply(), filter.Valuetime(), filter.Valuetime2()]);
	};
	filter.flyFieldText = function () {
		var f = filter.Field();
		return f ? (ko.unwrap(f.selectedFilterName) || filter.fieldText()) : '';
	};
	filter.openFlyEditor = function (runner) {
		flyRunner = runner;
		flySnapshot = flyState();
		if (!filter.Apply()) filter.Apply(true);
		filter.flyEditing(true);
	};
	filter.tryCloseFlyEditor = function () {
		var rows = $('[data-fly-filter-id="' + filter.uiId + '"]');
		var row = rows.filter(':visible').length ? rows.filter(':visible') : rows;
		if (document.activeElement && row.find(document.activeElement).length) $(document.activeElement).trigger('change');
		var ok = true;
		row.find('.dr-fly-editor').find('input, select').each(function () {
			var valid = reportVm && reportVm.isInputValid ? reportVm.isInputValid(this) : true;
			$(this).toggleClass('is-invalid', !valid);
			if (!valid) ok = false;
		});
		if (!ok) return;
		filter.flyEditing(false);
		if (flyState() !== flySnapshot && typeof flyRunner === 'function') flyRunner();
	};
	filter.flyEditing.subscribe(drOutsideClick(function (event) {
		var rows = document.querySelectorAll('[data-fly-filter-id="' + filter.uiId + '"]');
		if (!rows.length || _.some(rows, function (row) { return row.contains(event.target); })) return false;
		return !$(event.target).closest('.select2-container, .select2-dropdown, .ui-datepicker, .datepicker, .ui-autocomplete, .tribute-container, .popover').length;
	}, function () { filter.tryCloseFlyEditor(); }));
}

function filterGroupViewModel(args) {
	args = args || {};
	var self = this;

	self.isRoot = args.isRoot === true ? true : false;
	self.AndOr = ko.observable(args.AndOr || 'And');
	self.Filters = ko.observableArray([]);
	self.FilterGroups = ko.observableArray([]);

	self.editFiltersOnReport = function () {
		return !!(args.parent && ko.unwrap(args.parent.EditFiltersOnReport));
	};

	self.AddFilterGroup = function (e) {
		var newGroup = new filterGroupViewModel({ parent: args.parent, AndOr: ko.unwrap(e.AndOr), options: args.options, isSchedule: args.isSchedule });
		self.FilterGroups.push(newGroup);
		return newGroup;
	};

	self.RemoveFilterGroup = function (group) {
		self.FilterGroups.remove(group);
	};

	self.GetValuesInFilterGroupForFieldAndTable = function (tableName, fieldName) {
		var found = null;
		_.forEach(self.Filters(), function (x) {
			if (x.Field() && (x.Field().hasForeignKey && x.Field().foreignTable == tableName && x.Field().foreignKey == fieldName)) {
				found = x;
				return false;
			}
		});

		return found;
	}

	self.AddFilter = function (e, isFilterOnFly, printMode) {
		e = e || {};
		var datePart1, timePart1, datePart2, timePart2;
		var lookupList = ko.observableArray([]);
		var parentList = ko.observableArray([]);
		var lookupSqlInfo = null;
		var parentSqlInfo = null;

		var url = new URL(window.location.href);
		var filterId = url.searchParams.get("filterId");
		var filterValue = url.searchParams.get("filterValue");

		if (filterId && filterValue && e.FieldId == parseInt(filterId)) {
			e.Value1 = filterValue;
			e.Operator = "=";
		}
		function isDateTimeByMappings(val, mappings) {
			if (typeof val !== 'string') return false;
			if (!/\d{2}:\d{2}$/.test(val)) return false;
			const datePart = val.split(' ')[0];
			const formatRegexMap = {
				'mm/dd/yy': /^\d{2}\/\d{2}\/\d{4}$/,
				'dd/mm/yy': /^\d{2}\/\d{2}\/\d{4}$/,
				'yy/mm/dd': /^\d{4}\/\d{2}\/\d{2}$/,
				'dd.mm.yy': /^\d{2}\.\d{2}\.\d{4}$/
			};
			return Object.values(mappings).some(fmt => {
				const regex = formatRegexMap[fmt];
				return regex && regex.test(datePart);
			});
		}
		if (e.Value1) {
			if (e.Operator === 'range') {
				e.Value1 = e.Value1.replace(" undefined", "");
			} else if (isDateTimeByMappings(e.Value1, self.dateFormatMappings)) {
				[datePart1, timePart1] = e.Value1.split(" ");
				e.Value1 = datePart1;
			}
			lookupList.push({ id: e.Value1, text: e.Value1 });
		}
		if (e.Value2) {
			if (e.Operator === 'range') {
				e.Value2 = e.Value2.replace(" undefined", "");
			} else if (isDateTimeByMappings(e.Value2, self.dateFormatMappings)) {
				[datePart2, timePart2] = e.Value2.split(" ");
				e.Value2 = datePart2;
			}
			lookupList.push({ id: e.Value2, text: e.Value2 });
		}
		function parseInList(s) {
			var out = [], re = /'((?:[^']|'')*)'/g, m;
			s = '' + (s || '');
			while ((m = re.exec(s)) !== null) out.push(m[1].replace(/''/g, "'"));
			return out.length ? out : s.split(',').map(function (v) { return v.trim(); }).filter(function (v) { return v.length; });
		}
		var field = ko.observable();
		var valueIn = (e.Operator == 'in' || e.Operator == 'not in') ? parseInList(e.Value1) : [];
		var parentIn = e.ParentIn ? e.ParentIn.split(',') : [];
		var filter = {
			AndOr: ko.observable(e.AndOr),
			Field: field,
			Operator: ko.observable(e.Operator),
			Value: ko.observable((e.Operator == 'in' || e.Operator == 'not in') ? valueIn.join(', ') : e.Value1),
			Value2: ko.observable(e.Value2),
			ValueIn: ko.observableArray(valueIn.slice()),
			uiId: generateUniqueId(),
			LookupList: lookupList,
			ParentList: parentList,
			SearchLookupList: function (token) {
				var op = filter.Operator();
				var keep = (op === 'in' || op === 'not in') ? filter.ValueIn() : (filter.Value() ? [filter.Value()] : []);
				return runLookupSearch(lookupSqlInfo, lookupList, token, keep);
			},
			SearchParentList: function (token) { return runLookupSearch(parentSqlInfo, parentList, token, filter.ParentIn()); },
			SelectAllLookup: function () {
				var key = filter.IsConditionalFilter ? 'text' : 'id';
				var current = filter.ValueIn() || [];
				var seen = {};
				_.forEach(current, function (v) { seen[String(v)] = true; });
				filter.ValueIn(current.concat(_.filter(_.map(lookupList(), key), function (v) { return !seen[String(v)]; })));
			},
			ParentIn: ko.observableArray(parentIn),
			Apply: ko.observable(e.Apply != null ? e.Apply : true),
			EmailListColumn: ko.observable(e.EmailListColumn || ''),
			useEmailListColumn: ko.observable(!!e.EmailListColumn),
			IsFilterOnFly: isFilterOnFly === true ? true : false,
			IsConditionalFilter: e.IsConditionalFilter === true ? true : false,
			showParentFilter: ko.observable(true),
			fmtValue: ko.observable(e.Value1),
			fmtValue2: ko.observable(e.Value2),
			Valuetime: ko.observable(timePart1),
			Valuetime2: ko.observable(timePart2),
			_savedValueIn: valueIn.slice()
		};

		filter.useEmailListColumn.subscribe(function (on) { if (!on) filter.EmailListColumn(''); });

		var reportVm = args.parent;
		var savedSlicer = reportVm && reportVm._dateSlicerConfig && e.FieldId
			? _.find(reportVm._dateSlicerConfig, function (c) { return c.fieldId == e.FieldId; }) : null;
		filter.slicer = ko.observable(!!savedSlicer);
		filter.slicerOptions = ko.observableArray(savedSlicer && savedSlicer.options && savedSlicer.options.length
			? savedSlicer.options.slice(0, drSlicerMax) : drDateSlicerDefaults.slice());
		filter.slicerChoices = drDateSlicerChoices;
		filter.toggleSlicerOption = function (option) {
			if (filter.slicerOptions.indexOf(option) >= 0) {
				filter.slicerOptions.remove(option);
			} else {
				var order = drDateSlicerChoices;
				var kept = filter.slicerOptions().length >= drSlicerMax ? filter.slicerOptions().slice(1) : filter.slicerOptions();
				filter.slicerOptions(_.sortBy(kept.concat([option]), function (x) { return order.indexOf(x); }));
			}
		};
		filter.applySlicer = function (option) {
			if (reportVm && reportVm.applyDateSlicer) reportVm.applyDateSlicer(filter, option);
		};
		filter.slicerAllowed = args.isSchedule !== true;
		filter.slicer.subscribe(function (on) {
			if (!filter.slicerAllowed) return;
			if (on && reportVm && reportVm.allFilters) {
				_.forEach(reportVm.allFilters(), function (other) {
					if (other !== filter && other.slicer && other.slicer()) other.slicer(false);
				});
			}
			if (reportVm && reportVm.markFormatDirty) reportVm.markFormatDirty();
		});
		filter.editing = ko.observable(!e.FieldId && !e.FilterSettings);
		drFilterSummary(filter);
		drClearValueOnOperatorChange(filter);
		filter.tryFinishEditing = function () {
			var rows = $('[data-filter-id="' + filter.uiId + '"]');
			var row = rows.filter(':visible').length ? rows.filter(':visible') : rows;
			var ok = !!filter.Field();
			row.find('.dr-filter-editor').find('input, select').each(function () {
				var valid = reportVm && reportVm.isInputValid ? reportVm.isInputValid(this) : true;
				$(this).toggleClass('is-invalid', !valid);
				if (!valid) ok = false;
			});
			if (ok) filter.editing(false);
		};
		var watchOutsideClicks = drOutsideClick(function (event) {
			var rows = document.querySelectorAll('[data-filter-id="' + filter.uiId + '"]');
			if (!rows.length || _.some(rows, function (row) { return row.contains(event.target); })) return false;
			return !$(event.target).closest('.select2-container, .select2-dropdown, .ui-datepicker, .datepicker, .ui-autocomplete, .tribute-container, .dr-format-panel, .popover').length;
		}, function () { filter.tryFinishEditing(); });
		filter.editing.subscribe(watchOutsideClicks);
		watchOutsideClicks(filter.editing());

		drFlyPill(filter, reportVm);
		filter.slicerOptions.subscribe(function () { if (reportVm && reportVm.markFormatDirty) reportVm.markFormatDirty(); });

		//filter.Operator.subscribe(function () {
		//	filter.Value(null);
		//	filter.Value2(null);
		//});
		filter.Value.subscribe(function (value) {
			filter.fmtValue(value);
			var valueIn = [];
			if ((filter.Operator() === 'in' || filter.Operator() === 'not in') && value) {
				valueIn = value
					.split(',')                 // split first
					.map(v => v.trim())
					.map(v => v.replace(/^'+|'+$/g, '')) // remove edge quotes only
					.filter(v => v.length);     // remove empty
			}
			filter.ValueIn(valueIn);
		})
		filter.Value2.subscribe(function (value) {
			filter.fmtValue2(value)
		})
		function runLookupSearch(sqlInfo, targetList, token, keepValues) {
			if (!sqlInfo || !sqlInfo.sql) return;
			var previous = targetList().slice();
			return ajaxcall({
				type: 'POST',
				url: args.options.lookupListUrl,
				data: JSON.stringify({ lookupSql: sqlInfo.sql, connectKey: sqlInfo.connectKey, token: token || '' }),
				noBlocking: true
			}).done(function (list) {
				if (list.d) { list = list.d; }
				if (list.result) { list = list.result; }
				var merged = _.sortBy(list, 'text');
				// Anything already chosen has to stay in the list, otherwise removing its option
				// drops the selection.
				_.forEach(keepValues || [], function (v) {
					if (v === null || v === undefined || v === '') return;
					var key = String(v);
					if (_.some(merged, function (x) { return String(x.id) === key; })) return;
					var kept = _.find(previous, function (x) { return String(x.id) === key; });
					if (kept) merged.push(kept);
				});
				targetList(merged);
			});
		}

		function loadLookupList(fieldId, dataFilters, parentValues) {
			if (printMode === true) return;
			var model = { fieldId: fieldId, addToken: true };
			if (parentValues && parentValues.length > 0) model.parentFilterValues = JSON.stringify(parentValues);
			ajaxcall({
				url: args.options.apiUrl,
				data: {
					method: "/ReportApi/GetLookupList",
					model: JSON.stringify(model)
				},
				noBlocking: args.parent.ReportMode()=='dashboard'
			}).done(function (result) {
				if (result.d) { result = result.d; }
				if (result.result) { result = result.result; }
				lookupSqlInfo = { sql: result.sql, connectKey: result.connectKey };
				ajaxcall({
					type: 'POST',
					url: args.options.lookupListUrl,
					data: JSON.stringify({ lookupSql: result.sql, connectKey: result.connectKey, token: '' }),
					noBlocking: args.parent.ReportMode() == 'dashboard'
				}).done(function (list) {
					if (list.d) { list = list.d; }
					if (list.result) { list = list.result; }
					var value = filter.Value();
					lookupList(_.sortBy(list, 'text'));
					if (value && !filter.Value()) {
						filter.Value(value);
					}
					var savedIn = (filter._savedValueIn && filter._savedValueIn.length > 0) ? filter._savedValueIn.slice() : valueIn.slice();
					if (savedIn.length > 0) {
						setTimeout(function () {
							filter.ValueIn([]);
							filter.ValueIn(savedIn);
							setTimeout(function () { applyValueInToSelect2(filter, savedIn); }, 0);
							filter._savedValueIn = [];
						}, 0);
					}
					valueIn = [];
				});
			});
		}

		function applyValueInToSelect2(f, vals) {
			var sel = document.querySelector('#filter-' + (f.Field() && f.Field().uiId) + ' select[multiple]');
			if (sel && window.$ && $(sel).data('select2')) {
				$(sel).val(vals).trigger('change.select2');
				$(sel).trigger('change');
				var $form = $(sel).closest('form');
				if ($form.length && $.fn.valid && $form.data('validator')) {
					$(sel).valid();
				}
			}
		}

		var addingFilter = true;
		field.subscribe(function (newField) {
			if (!addingFilter) filter.Value(null);
			if (newField && newField.hasForeignKey) {

				if (newField.hasForeignParentKey) {

					filter.ParentIn.subscribe(function (newValue) {
						loadLookupList(newField.fieldId, args.options.dataFilters, newValue);
					});

					var existingParentFilter = self.GetValuesInFilterGroupForFieldAndTable(newField.foreignParentTable, newField.foreignParentKeyField);
					if (!existingParentFilter) {
						if (printMode === true) return;
						ajaxcall({
							url: args.options.apiUrl,
							data: {
								method: "/ReportApi/GetLookupList",
								model: JSON.stringify({ fieldId: newField.fieldId, dataFilters: args.options.dataFilters, parentLookup: true, addToken: true })
							},
							noBlocking: args.parent.ReportMode() == 'dashboard'
						}).done(function (result) {
							if (result.d) { result = result.d; }
							if (result.result) { result = result.result; }
							parentSqlInfo = { sql: result.sql, connectKey: result.connectKey };
							ajaxcall({
								type: 'POST',
								url: args.options.lookupListUrl,
								data: JSON.stringify({ lookupSql: result.sql, connectKey: result.connectKey, token: '' }),
								noBlocking: args.parent.ReportMode() == 'dashboard'
							}).done(function (list) {
								if (list.d) { list = list.d; }
								if (list.result) { list = list.result; }
								parentList(_.sortBy(list, 'text'));
								if (parentIn.length > 0) {
									filter.ParentIn(parentIn);
									parentIn = [];
								}
							});
						});

						loadLookupList(newField.fieldId, args.options.dataFilters);
					} else {
						filter.showParentFilter(false);
						existingParentFilter.Value.subscribe(function (newValue) {
							filter.ParentIn(newValue ? [newValue] : null);
						});

						existingParentFilter.ValueIn.subscribe(function (newValue) {
							filter.ParentIn(newValue);
						});

						filter.ParentIn(existingParentFilter.Operator() == '=' ? (existingParentFilter.Value() ? [existingParentFilter.Value()] : []) : existingParentFilter.ValueIn())
					}

				}

				else
					loadLookupList(newField.fieldId, args.options.dataFilters);

			}

			attachFilterLookup(args.options, newField, filter);
			if (newField && !newField.fieldId && newField.tableName === "Custom" && !newField.dynamicTableId) {
				if (newField.fieldFormat()) newField.fieldType = '';
				if (['Percentage', 'Number', 'Decimal', 'Currency', 'Days', 'Hours', 'Minutes', 'Seconds'].indexOf(newField.fieldFormat()) >= 0 || ['Int', 'Decimal'].indexOf(newField.fieldType) >= 0) {
					newField.fieldType = "Int";
					newField.fieldFilter = ['=', '>', '<', '>=', '<=', 'in', 'not in', 'not equal', 'between', 'is blank', 'is not blank'];
				} 
				else if (['Date', 'Date and Time', 'Time'].indexOf(newField.fieldFormat()) >= 0 || ['Date', 'DateTime'].indexOf(newField.fieldType) >= 0) {
					if (newField.fieldFormat() === 'Date') {
						newField.fieldType = 'Date';
					}
					else if (newField.fieldFormat() === 'Date and Time' || newField.fieldFormat() === 'Time') {
						newField.fieldType = 'DateTime';
					}
					newField.fieldFilter = ['=', '>', '<', '>=', '<=', 'not equal', 'between', 'range', 'is blank', 'is not blank'];
				} else {
					newField.fieldType = newField.fieldType || "Varchar";
					newField.fieldFilter = ['=', 'in', 'not in', 'like', 'not like', 'not equal', 'is blank', 'is not blank'];
				}
			}
			if (newField && newField.restrictedDateRange && newField.fieldType == 'DateTime') {
				// apply date range selection
				filter.Value.subscribe(function (newValue) {
					if (newValue && filter.Operator() == 'range') {
						if (!self.isRangeValid(newValue, newField.restrictedDateRange)) {
							toastr.error("Filter range is more than " + newField.restrictedDateRange + ". Please choose a shorter date range");
							filter.Value(null);
						}
					}
					if (newValue && filter.Operator() == 'between') {
						var newValue2 = filter.Value2();
						if (self.isDate(newValue) && self.isDate(newValue2) && !self.isBetweenValid(newValue, filter.Value2(), newField.restrictedDateRange)) {
							toastr.error("Filter range is more than " + newField.restrictedDateRange + ". Please choose a shorter date range");
							filter.Value(null);
						}
					}
				});

				filter.Value2.subscribe(function (newValue2) {
					var newValue1 = filter.Value();
					if (self.isDate(newValue1) && self.isDate(newValue2) && filter.Operator() == 'between') {
						if (!self.isBetweenValid(newValue1, newValue2, newField.restrictedDateRange)) {
							toastr.error("Filter range is more than " + newField.restrictedDateRange + ". Please choose a shorter date range");
							filter.Value2(null);
						}
					}
				});
			}
			if (newField) newField.uiId = generateUniqueId();
		});
		if (e.FieldId == 0 || e.FieldId == undefined) {
			var customFieldName = e.fieldName || (e.FilterSettings ? JSON.parse(e.FilterSettings).CustomFieldName : null);
			field(args.parent.FindCustomField(customFieldName));
			if (field()) field().uiId = generateUniqueId();
		}
		else if (e.FieldId) {
			field(args.parent.FindField(e.FieldId));
			if (field()) field().uiId = generateUniqueId();
		} else if (e.FilterSettings) {
			field(args.parent.FindDynamicField(JSON.parse(e.FilterSettings)));
			if (field()) field().uiId = generateUniqueId();
		} 

		filter.compareTo = ko.computed(function () {
			return field() ? _.filter(args.parent.AdditionalSeries(), function (x) { return x.Field().fieldId == field().fieldId; }) : [];
		});
		filter.removeSeries = function (series) {
			if (args.parent && args.parent.RemoveSeries) args.parent.RemoveSeries(series);
		};
		filter.compareText = function () {
			return _.map(filter.compareTo(), function (c) { return ko.unwrap(c.Value); }).join(', ');
		};

		self.Filters.push(filter);
		addingFilter = false;
		return filter;
	};

	self.RemoveFilter = function (filter) {
		if (filter.compareTo && args.parent && args.parent.AdditionalSeries) {
			_.forEach(filter.compareTo().slice(), function (series) { args.parent.AdditionalSeries.remove(series); });
		}
		self.Filters.remove(filter);
		if (args.parent && typeof args.parent.reportChanged == 'function') args.parent.reportChanged();
	};

	self.isRangeValid = function (selectedRange, restrictedRange) {
		if (!selectedRange || !restrictedRange) return false;

		var tokens = restrictedRange.split(' ');
		var rangeNumber = parseInt(tokens[0]);
		var rangePeriod = tokens[1];

		var isValid = true;
		if (selectedRange == 'This Month To Date') {
			if (rangePeriod == 'Years') isValid = false;
			if (rangePeriod == 'Days' && rangeNumber < 30) isValid = false;
		}
		else if (selectedRange.indexOf('Month') >= 0) {
			if (rangePeriod == 'Years') isValid = false;
			if (rangePeriod == 'Days' && rangeNumber < 30) isValid = false;
		}
		if (selectedRange == 'This Year To Date') {
			if (rangePeriod == 'Months' && rangeNumber < 12) isValid = false;
			if (rangePeriod == 'Days' && rangeNumber < 365) isValid = false;
		}
		else if (selectedRange.indexOf('Year') >= 0) {
			if (rangePeriod == 'Months' && rangeNumber < 12) isValid = false;
			if (rangePeriod == 'Days' && rangeNumber > 365) isValid = false;
		}
		else if (selectedRange.indexOf('Week') >= 0) {
			if (rangePeriod == 'Days' && rangeNumber < 7) isValid = false;
		}
		else if (selectedRange == 'Last 30 Days') {
			if (rangePeriod == 'Days' && rangeNumber < 30) isValid = false;
		}

		return isValid;
	}

	self.isBetweenValid = function (date1, date2, restrictedRange) {
		var tokens = restrictedRange.split(' ');
		var rangeNumber = parseInt(tokens[0]);
		var rangePeriod = tokens[1];

		var diffDays = (new Date(date2) - new Date(date1)) / (1000 * 3600 * 24);
		var isValid = true;

		switch (rangePeriod) {
			case "Days": isValid = diffDays < rangeNumber && diffDays > 0; break;
			case "Months": isValid = diffDays < (rangeNumber * 30); break;
			case "Years": isValid = diffDays < (rangeNumber * 365); break;
		}

		return isValid;
	}

	self.isDate = function (date) {
		if (!date) return false;
		return (new Date(date) !== "Invalid Date") && !isNaN(new Date(date));
	}
}

function sanitizeSummernoteHtml(html) {
	if (!html) return html;
	var $tmp = $('<div>').html(html);
	$tmp.find('.resize-row, .resize-col, .note-control-selection, .note-table-resize-handle').remove();
	var $paragraphs = $tmp.find('p');
	$paragraphs.each(function (i) {
		var $p = $(this);
		var isEmpty = $p.text().replace(/\u00A0/g, '').trim() === '' && $p.children().not('br').length === 0;
		if (isEmpty) {
			$p.remove();
		} else {
			var isLast = (i === $paragraphs.length - 1);
			$p.replaceWith($p.html() + (isLast ? '' : '<br>'));
		}
	});
	return $tmp.html();
}

function confirmDiscardChanges(designer, proceed) {
	if (!designer.isDirty || !designer.isDirty()) { proceed(); return; }
	bootbox.confirm({
		title: 'Discard changes?',
		message: 'You have unsaved changes. Do you want to continue without saving?',
		buttons: { cancel: { label: 'Keep editing' }, confirm: { label: 'Discard changes', className: 'btn-danger' } },
		callback: function (ok) { if (ok) proceed(); }
	});
}

function addDirtyTracking(designer, editorSelector, getState) {
	var snapshot = null;
	var editorCode = function () {
		var code = '';
		try { code = $(editorSelector).summernote('code') || ''; } catch (e) { code = ''; }
		if (typeof code !== 'string') code = '';
		return code.replace(/<p><br><\/p>/g, '').trim();
	};
	var state = function () { return JSON.stringify(getState().concat([editorCode()])); };
	designer.takeSnapshot = function () { snapshot = state(); };
	designer.isDirty = function () { return !designer.executeMode && snapshot !== null && state() !== snapshot; };
}

function addClientScopePicker(designer, options, scopeId, applyScope) {
	designer.scopeSearch = ko.observable('');
	designer.scopeLabel = function () { return options.clientIdLabel ? options.clientIdLabel() : 'Client Id'; };
	var known = function () {
		var list = options.clientIdOptions ? options.clientIdOptions() : [];
		var byId = {};
		var result = [];
		_.forEach(list, function (c) { if (c && c.id && !byId[c.id]) { byId[c.id] = true; result.push({ id: c.id, text: c.text || c.id }); } });
		_.forEach(designer.clientListIds() || [], function (id) { if (id && !byId[id]) { byId[id] = true; result.push({ id: id, text: id }); } });
		var cur = scopeId() || '';
		if (cur && !byId[cur]) result.push({ id: cur, text: cur });
		return result;
	};
	designer.scopeName = function (id) {
		if (!id) return 'Global (all clients)';
		var m = _.find(known(), function (c) { return c.id == id; });
		return m ? m.text : id;
	};
	designer.scopeText = ko.pureComputed(function () { return designer.scopeName(scopeId()); });
	designer.scopeChoices = ko.pureComputed(function () {
		var q = (designer.scopeSearch() || '').trim();
		var ql = q.toLowerCase();
		var used = designer.clientListIds() || [];
		var cur = scopeId() || '';
		var all = [{ id: '', text: 'Global (all clients)' }].concat(known());
		var matches = _.filter(all, function (c) {
			return !ql || String(c.text).toLowerCase().indexOf(ql) >= 0 || String(c.id).toLowerCase().indexOf(ql) >= 0;
		});
		var choices = _.map(matches, function (c) {
			return { id: c.id, text: c.text, showId: c.id && c.text != c.id, hasItems: !c.id || used.indexOf(c.id) >= 0, current: c.id === cur, custom: false };
		});
		if (q && !_.some(all, function (c) { return String(c.id).toLowerCase() === ql; })) {
			choices.push({ id: q, text: q, showId: false, hasItems: false, current: false, custom: true });
		}
		return choices;
	});
	designer.openScope = function () {
		designer.scopeSearch('');
		return true;
	};
	designer.pickScope = function (choice, e) {
		var toggle = e && e.target && e.target.closest('.dropdown') ? e.target.closest('.dropdown').querySelector('[data-bs-toggle="dropdown"]') : null;
		if (toggle && window.bootstrap) bootstrap.Dropdown.getOrCreateInstance(toggle).hide();
		designer.scopeSearch('');
		if ((choice.id || '') === (scopeId() || '')) return;
		confirmDiscardChanges(designer, function () { applyScope(choice.id || ''); });
	};
	designer.scopeKeydown = function (data, e) {
		if (e.key === 'Enter') {
			e.preventDefault();
			var first = designer.scopeChoices()[0];
			if (first) designer.pickScope(first, e);
			return false;
		}
		return true;
	};
}

var headerDesigner = function (options) {
	var self = this;
	self.UseReportHeader = ko.observable(options.useReportHeader === true ? true : false);
	self.IncludeOnEveryPage = ko.observable(false);

	self.headerHtml = ko.observable('');
	self.clientId = ko.observable();
	self.clientListIds = ko.observableArray([]);
	self.selectedHeaderClientId = ko.observable('');
	self.headerClientId = ko.observable('');
	self.executeMode = false;
	// Users who manage headers and footers through the permission rather than Admin Mode can only work on
	// their own Client Id's. The server enforces this too.
	self.isTenantScoped = function () { return options.isAdmin ? !options.isAdmin() : false; };
	self.tenantClientId = function () { return ((options.userClientId || '') + '').split(',')[0].trim(); };
	var adminModeFlag = function () { return options.isAdmin ? options.isAdmin() : false; };

	// Named-header support (multiple headers per client/global scope, one default).
	self.headersList = ko.observableArray([]);
	self.selectedHeaderId = ko.observable(0);
	self.headerName = ko.observable('');
	self.isDefault = ko.observable(false);
	// The client-id text box is hidden until the admin chooses to target a different client.
	self.showClientScope = ko.observable(false);
	// ClientId scope of the header currently loaded in the editor; used to detect a scope change on
	// save so we insert a new header instead of moving/overwriting the loaded one.
	self.loadedHeaderClientId = '';
	// When rendering a specific report at runtime, the report's chosen header id (0 = use default).
	self.reportHeaderId = ko.observable(0);

	self.init = function (executeMode) {
		$('#report-header-editor').summernote({
			height: 150,
			popover: {
				image: [
					['image', ['resizeFull', 'resizeHalf', 'resizeQuarter', 'resizeNone']],
					['float', ['floatLeft', 'floatRight', 'floatNone']],
					['remove', ['removeMedia']]
				],
				link: [
					['link', ['linkDialogShow', 'unlink']]
				],
				table: [
					['add', ['addRowDown', 'addRowUp', 'addColLeft', 'addColRight']],
					['delete', ['deleteRow', 'deleteCol', 'deleteTable']],
					['color', ['bgcolor', 'tablefullwidth']]
				],
				air: [
					['color', ['color']],
					['font', ['bold', 'underline', 'clear']],
					['para', ['ul', 'paragraph']],
					['table', ['table']],
					['insert', ['link', 'picture']]
				]
			},
			toolbar: [
				['style', ['style']],
				['font', ['bold', 'italic', 'underline', 'clear']],
				['fontname', ['fontname', 'fontsize']],
				['color', ['color']],
				['para', ['ul', 'ol', 'paragraph']],
				['table', ['table']],
				['insert', ['link', 'picture', 'hr']],
				['view', ['fullscreen', 'codeview']]
			],
			tableresize: true
		});
		self.executeMode = executeMode;
		if (!executeMode && self.isTenantScoped()) {
			self.headerClientId(self.tenantClientId());
			self.loadedHeaderClientId = self.tenantClientId();
		}
		// Runtime rendering resolves a single header; the admin designer manages the list.
		return executeMode ? self.loadHtmlHeader(false) : self.loadHeadersList();
	};

	self.insertPlaceholder = function (placeholder) {
		try {
			var $editor = $('#report-header-editor');
			$editor.summernote('editor.focus');
			$editor.summernote('editor.insertText', placeholder);
			var cleaned = sanitizeSummernoteHtml($editor.summernote('code'));
			if (cleaned !== $editor.summernote('code')) {
				$editor.summernote('code', cleaned);
			}
		} catch (e) { }
	};
	// Builds the "Name (Default)" label shown in the header picker.
	var headerLabel = function (h) {
		return (h.name || 'Untitled') + (h.isDefault ? ' (Default)' : '');
	};

	// Loads the list of named headers for the currently selected scope, then loads one into the editor.
	self.loadHeadersList = function () {
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetReportHeadersList",
				model: JSON.stringify({ headerClientId: self.headerClientId(), forceGlobal: !self.executeMode && !self.isTenantScoped() })
			}
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			var saved = (result.headers || []).map(function (h) { return { id: h.id, name: h.name, isDefault: h.isDefault, useHeader: h.useHeader !== false, label: headerLabel(h) }; });
			// Always offer an explicit "New Header" option (id 0) so selecting/creating a new header is
			// a valid dropdown value and Knockout won't snap it back to an existing header.
			var list = [{ id: 0, name: '', isDefault: false, label: '➕ New Header' }].concat(saved);
			self.clientListIds(result.clientIds || []);
			self.headersList(list);
			if (saved.length > 0) {
				var def = saved.filter(function (h) { return h.isDefault; })[0] || saved[0];
				// Overall on/off is a scope-level setting, taken from the scope's default header.
				self.UseReportHeader(def.useHeader !== false);
				self.selectedHeaderId(def.id);
				self.loadHeaderById();
			} else {
				self.UseReportHeader(true);
				self.selectedHeaderId(0);
				self.newHeader();
			}
		});
	};

	// Switches the managed scope to whatever client id is now in the box (blank = Global), then lists
	// that scope's headers. Prevents editing a loaded header from silently moving it to a new scope.
	self.applyHeaderScope = function () {
		var cid = self.headerClientId() || '';
		if (cid === '' || self.clientListIds().indexOf(cid) >= 0) {
			self.selectedHeaderClientId(cid);
		}
		return self.loadHeadersList();
	};

	// Cancels the client-id entry, reverting to the scope of the loaded header and hiding the box.
	self.cancelHeaderScope = function () {
		self.showClientScope(false);
		var prev = self.loadedHeaderClientId || '';
		self.headerClientId(prev);
		if (prev === '' || self.clientListIds().indexOf(prev) >= 0) {
			self.selectedHeaderClientId(prev);
		}
		return self.loadHeadersList();
	};

	self.newHeader = function () {
		self.selectedHeaderId(0);
		self.headerName('');
		// New header is the default only when the scope currently has none.
		self.isDefault(self.headersList().filter(function (h) { return h.id > 0; }).length === 0);
		self.UseReportHeader(true);
		self.IncludeOnEveryPage(false);
		self.headerHtml('');
		self.loadedHeaderClientId = self.headerClientId() || '';
		self.showClientScope(false);
		$('#report-header-editor').summernote('code', '');
		self.takeSnapshot();
	};

	self.loadHeaderById = function () {
		var id = self.selectedHeaderId();
		if (!id || id <= 0) { self.newHeader(); return; }
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetReportHeaderById",
				model: JSON.stringify({ id: id })
			}
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			self.headerName(result.name || '');
			self.isDefault(result.isDefault === true);
			self.IncludeOnEveryPage(result.includeOnEveryPage === true);
			self.headerClientId(result.clientId || '');
			self.loadedHeaderClientId = result.clientId || '';
			self.showClientScope(false);
			self.headerHtml(decodeURIComponent(result.headerJson || ''));
			$('#report-header-editor').summernote('code', decodeURIComponent(result.headerJson || '') || '');
			self.takeSnapshot();
		});
	};

	self.deleteHeader = function () {
		var id = self.selectedHeaderId();
		if (!id || id <= 0) { self.newHeader(); return; }
		bootbox.confirm("Are you sure you want to delete this header?", function (ok) {
			if (!ok) return;
			ajaxcall({
				url: options.apiUrl,
				data: {
					method: "/ReportApi/DeleteReportHeader",
					model: JSON.stringify({ id: id, adminMode: adminModeFlag() })
				}
			}).done(function () {
				toastr.success('Header deleted');
				self.selectedHeaderId(0);
				self.loadHeadersList();
			});
		});
	};

	self.saveHtmlHeader = function () {
		// If the client scope was changed on a loaded header, save as a NEW header for that scope
		// rather than moving/overwriting the original.
		var saveId = self.selectedHeaderId();
		if (saveId > 0 && (self.headerClientId() || '') !== (self.loadedHeaderClientId || '')) {
			saveId = 0;
		}
		// Name is required and must be unique within the current client/global scope.
		var name = (self.headerName() || '').trim();
		if (!name) { toastr.warning('Please enter a header name.'); return; }
		var dup = self.headersList().filter(function (h) {
			return h.id > 0 && h.id !== saveId && (h.name || '').trim().toLowerCase() === name.toLowerCase();
		});
		if (dup.length) { toastr.warning('A header named "' + name + '" already exists for ' + (self.headerClientId() ? self.scopeText() : 'Global') + '. Please choose a unique name.'); return; }

		var htmlContent = $('#report-header-editor').summernote('code');
		var data = encodeURIComponent(htmlContent);
		return ajaxcall({
			url: options.apiUrl.replace('CallReportApi', 'PostReportApi'),
			type: "POST",
			data: JSON.stringify({
				method: "/ReportApi/SaveReportHeader",
				id: saveId,
				name: name,
				isDefault: self.isDefault(),
				headerJson: data,
				useReportHeader: self.UseReportHeader(),
				includeOnEveryPage: self.IncludeOnEveryPage(),
				headerClientId: self.isTenantScoped() ? self.tenantClientId() : (self.headerClientId() || ''),
				adminMode: adminModeFlag()
			})
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			toastr.success('Report Header changes saved');
			var selectedClient = self.headerClientId();
			if (selectedClient && self.clientListIds().indexOf(selectedClient) < 0) {
				self.clientListIds.push(selectedClient);
			}
			self.selectedHeaderClientId(selectedClient || '');
			// Reload the scope's list so a new id / default change / name is reflected, keeping the saved header selected.
			var savedId = (result && result.id) ? result.id : self.selectedHeaderId();
			self.loadHeadersList().done(function () {
				if (savedId && self.headersList().filter(function (h) { return h.id === savedId; }).length > 0) {
					self.selectedHeaderId(savedId);
					self.loadHeaderById();
				}
			});
		});
	}

	self.selectedHeaderClientId.subscribe(function (newValue) {
		self.headerClientId(newValue);
	})

	addDirtyTracking(self, '#report-header-editor', function () {
		return [self.headerName() || '', !!self.isDefault(), !!self.IncludeOnEveryPage(), !!self.UseReportHeader(), self.headerClientId() || ''];
	});

	addClientScopePicker(self, options, self.headerClientId, function (id) {
		self.headerClientId(id);
		self.selectedHeaderClientId(id);
		self.loadHeadersList();
	});

	// Runtime rendering: resolve the header this report should show (chosen -> client default -> global default).
	self.loadHtmlHeader = function (editing) {
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetReportHeader",
				model: JSON.stringify({ headerClientId: self.selectedHeaderClientId(), forceGlobal: !self.executeMode, reportHeaderId: self.reportHeaderId() || 0 })
			}
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			if (!editing) {
				self.UseReportHeader(result.useReportHeader);
			}
			self.IncludeOnEveryPage(result.includeOnEveryPage === true);
			self.headerHtml(decodeURIComponent(result.headerJson || ''));
			self.clientListIds(result.clientIds || []);
			$('#report-header-editor').summernote('code', decodeURIComponent(result.headerJson || '') || '');
		});

	}
}
var footerDesigner = function (options) {
	var self = this;
	self.UseReportFooter = ko.observable(options.useReportFooter === true ? true : false);
	self.IncludeOnEveryPage = ko.observable(false);

	self.footerHtml = ko.observable('');
	self.clientId = ko.observable();
	self.clientListIds = ko.observableArray([]);
	self.selectedFooterClientId = ko.observable('');
	self.footerClientId = ko.observable('');
	self.showClientScope = ko.observable(false);
	self.loadedFooterClientId = '';
	self.executeMode = false;
	// Users who manage headers and footers through the permission rather than Admin Mode can only work on
	// their own Client Id's. The server enforces this too.
	self.isTenantScoped = function () { return options.isAdmin ? !options.isAdmin() : false; };
	self.tenantClientId = function () { return ((options.userClientId || '') + '').split(',')[0].trim(); };
	var adminModeFlag = function () { return options.isAdmin ? options.isAdmin() : false; };
	self.init = function (executeMode) {
		$('#report-footer-editor').summernote({
			height: 150,
			popover: {
				image: [
					['image', ['resizeFull', 'resizeHalf', 'resizeQuarter', 'resizeNone']],
					['float', ['floatLeft', 'floatRight', 'floatNone']],
					['remove', ['removeMedia']]
				],
				link: [
					['link', ['linkDialogShow', 'unlink']]
				],
				table: [
					['add', ['addRowDown', 'addRowUp', 'addColLeft', 'addColRight']],
					['delete', ['deleteRow', 'deleteCol', 'deleteTable']],
					['color', ['bgcolor', 'tablefullwidth']]
				],
				air: [
					['color', ['color']],
					['font', ['bold', 'underline', 'clear']],
					['para', ['ul', 'paragraph']],
					['table', ['table']],
					['insert', ['link', 'picture']]
				]
			},
			toolbar: [
				['style', ['style']],
				['font', ['bold', 'italic', 'underline', 'clear']],
				['fontname', ['fontname', 'fontsize']],
				['color', ['color']],
				['para', ['ul', 'ol', 'paragraph']],
				['table', ['table']],
				['insert', ['link', 'picture', 'hr']],
				['view', ['fullscreen', 'codeview']]
			],
			tableresize: true
		});
		self.executeMode = executeMode;
		if (!executeMode && self.isTenantScoped()) {
			self.footerClientId(self.tenantClientId());
			self.loadedFooterClientId = self.tenantClientId();
		}
		return self.loadHtmlFooter(false);
	};

	self.insertPlaceholder = function (placeholder) {
		try {
			var $editor = $('#report-footer-editor');
			$editor.summernote('editor.focus');
			$editor.summernote('editor.insertText', placeholder);
			var cleaned = sanitizeSummernoteHtml($editor.summernote('code'));
			if (cleaned !== $editor.summernote('code')) {
				$editor.summernote('code', cleaned);
			}
		} catch (e) { }
	};
	self.saveHtmlFooter = function () {
		var htmlContent = $('#report-footer-editor').summernote('code');
		var data = encodeURIComponent(htmlContent);
		return ajaxcall({
			url: options.apiUrl.replace('CallReportApi', 'PostReportApi'),
			type: "POST",
			data: JSON.stringify({
				method: "/ReportApi/SaveReportFooter",
				footerJson: data,
				useReportFooter: self.UseReportFooter(),
				includeOnEveryPage: self.IncludeOnEveryPage(),
				footerClientId: self.isTenantScoped() ? self.tenantClientId() : (self.footerClientId() || ''),
				adminMode: adminModeFlag()
			})
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			toastr.success('Report Footer changes saved');
			self.takeSnapshot();
			var selectedId = self.footerClientId();
			if (selectedId && self.clientListIds().indexOf(selectedId) < 0) {
				self.clientListIds.push(selectedId);
			}
			self.selectedFooterClientId(selectedId || '');
			self.loadedFooterClientId = selectedId || '';
			self.showClientScope(false);
		});
	}

	self.selectedFooterClientId.subscribe(function (newValue) {
		self.footerClientId(newValue);
	})

	addDirtyTracking(self, '#report-footer-editor', function () {
		return [!!self.IncludeOnEveryPage(), !!self.UseReportFooter(), self.footerClientId() || ''];
	});

	addClientScopePicker(self, options, self.footerClientId, function (id) {
		self.footerClientId(id);
		self.selectedFooterClientId(id);
		self.loadHtmlFooter(false);
	});

	// Switches the footer's client scope to whatever is in the box (blank = Global) and reloads it.
	self.applyFooterScope = function () {
		var cid = self.footerClientId() || '';
		if (cid === '' || self.clientListIds().indexOf(cid) >= 0) {
			self.selectedFooterClientId(cid);
		}
		return self.loadHtmlFooter(false);
	};

	// Cancels the client-id entry, reverting to the loaded scope and hiding the box.
	self.cancelFooterScope = function () {
		self.showClientScope(false);
		var prev = self.loadedFooterClientId || '';
		self.footerClientId(prev);
		if (prev === '' || self.clientListIds().indexOf(prev) >= 0) {
			self.selectedFooterClientId(prev);
		}
		return self.loadHtmlFooter(true);
	};

	self.loadHtmlFooter = function (editing) {
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetReportFooter",
				model: JSON.stringify({ footerClientId: self.footerClientId(), forceGlobal: !self.executeMode && !self.isTenantScoped() })
			}
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			if (!editing) {
				self.UseReportFooter(result.useReportFooter);
			}
			self.IncludeOnEveryPage(result.includeOnEveryPage === true);
			self.footerHtml(decodeURIComponent(result.footerJson || ''));
			self.clientListIds(result.clientIds);
			self.loadedFooterClientId = self.footerClientId() || '';
			self.showClientScope(false);
			$('#report-footer-editor').summernote('code', decodeURIComponent(result.footerJson || '') || '');
			self.takeSnapshot();
		});
	}
}

// Attaches the text autocomplete to a filter's inputs. Re-runnable, because the run view renders
// its own copy of the inputs after the designer has already wired up its own.
function attachFilterLookup(options, field, filter) {
	if (!field || !field.fieldId || field.isProcParameter || field.hasForeignKey || field.fieldType != 'Varchar') return;
	var attempts = 0;
	var trySetupLookup = function () {
		attempts++;
		var hasInputs = ['C', 'F', 'M', 'P'].some(function (p) {
			return document.querySelector('[id="ctl-' + p + '-' + filter.uiId + '"]')
				|| document.querySelector('[id="ctl-' + p + '-' + field.uiId + '"]');
		});
		if (hasInputs) {
			new textQuery(options).setupLookup(field, filter);
		} else if (attempts < 15) {
			setTimeout(trySetupLookup, 500);
		}
	};
	setTimeout(trySetupLookup, 100);

	if (ko.isObservable(filter.Operator) && !filter._lookupAttachSub) {
		filter._lookupAttachSub = filter.Operator.subscribe(function () {
			attempts = 0;
			setTimeout(trySetupLookup, 100);
		});
	}
}

// AI quick prompts, shared by the report and dashboard builders
var aiFieldKind = function (f) {
	var type = (ko.unwrap(f.fieldType) || '').toLowerCase();
	var fmt = ko.unwrap(f.fieldFormat) || '';
	if (/date|time/.test(type) || fmt === 'Date' || fmt === 'Date and Time') return 'date';
	if (/int|decimal|money|float|double|numeric|real|currency|number/.test(type) || ['Currency', 'Percentage', 'Decimal', 'Number'].indexOf(fmt) >= 0) return 'number';
	if (/char|text|string/.test(type)) return 'text';
	return '';
};
var aiIsIdField = function (name) { return /^id$|[_ ]id$|[a-z]Id$|ID$|key$/i.test(name || '') && !/paid$/i.test(name || ''); };
var aiIsFlagField = function (name) { return /^([Ii]s|[Hh]as|[Nn]o|[Cc]an|[Ww]as)([\s_]|[A-Z])/.test(name || ''); };
var aiPickField = function (fields, kind, preferred) {
	var list = _.filter(fields, function (f) {
		var name = ko.unwrap(f.fieldName);
		return aiFieldKind(f) === kind && !aiIsIdField(name) && !(kind === 'number' && aiIsFlagField(name));
	});
	return _.find(list, function (f) { return preferred.test(ko.unwrap(f.fieldName)); }) || list[0];
};
var aiTableName = function (t) { return t ? (t.displayName || t.tableName || '') : ''; };
var aiMeasureName = /amount|total|price|sales|revenue|cost|freight|qty|quantity|balance|value/i;
var aiTableShape = function (t, fields) {
	fields = fields || t.fields || [];
	var name = function (f) { return f ? (ko.unwrap(f.fieldLabel) || ko.unwrap(f.fieldName)) : ''; };
	var number = name(aiPickField(fields, 'number', aiMeasureName));
	return {
		table: aiTableName(t),
		number: number,
		measure: aiMeasureName.test(number),
		category: name(aiPickField(fields, 'text', /name|category|type|status|region|country|state|city|department|group/i)),
		date: name(aiPickField(fields, 'date', /date|created|order|time/i))
	};
};
var aiBestTable = function (tables) {
	return _.maxBy(_.map(tables, function (t) { return aiTableShape(t); }), function (x) {
		return (x.measure ? 3 : x.number ? 1 : 0) + (x.category ? 1 : 0) + (x.date ? 1 : 0);
	}) || null;
};

var reportViewModel = function (options) {
	var self = this;

	options = options || {};
	self._chartUid = 'dr' + Math.random().toString(36).slice(2);
	options.userSettings = options.userSettings || {};
	options.userId = options.userSettings.currentUserId || "";
	options.users = options.userSettings.users;
	options.userRoles = options.userSettings.userRoles;

	self.currentUserId = options.userSettings.currentUserId;
	window.currentUserId = options.userSettings.currentUserId || window.currentUserId;

	self.currentUserRole = (options.userSettings.currentUserRoles || []).join();
	self.currentUserName = options.userSettings.currentUserName;
	self.allowAdmin = ko.observable(options.userSettings.allowAdminMode);
	self.userIdForSchedule = options.userSettings.userIdForSchedule || self.currentUserId;
	self.userIdForFilter = options.userSettings.userIdForFilter || '';

	self.clientId = options.userSettings.clientId;
	self.clientIdLabelText = ko.observable('Client Id');
	self.clientIdOptions = ko.observableArray([]);
	self.onlyFavorites = ko.observable(false);
	self.ChartData = ko.observable();
	self.ReportName = ko.observable();
	self.ReportType = ko.observable("List");
	self.mapRegion = ko.observable('');
	self.mapRegions = ['World', 'US States', 'North America', 'Other'];
	self.otherMapRegion = ko.observable('');
	self.ReportDescription = ko.observable();
	self.FolderID = ko.observable();
	self.ReportID = ko.observable();
	self.seriesTypes = [
		{ value: 'bars', label: 'Bars' },
		{ value: 'line', label: 'Line' },
		{ value: 'area', label: 'Area' }
	];
	self.htmlEditorInit = false;

	self.Tables = ko.observableArray([]);
	self.CategorizedTables = ko.observableArray([]);
	self.Procs = ko.observableArray([]);
	self.SelectedTable = ko.observable();
	self.SelectedProc = ko.observable();

	self.CustomChooseFields = ko.observableArray([]);
	self.ChooseFields = ko.observableArray([]); // List of fields to show in First List to choose from
	self.ChosenFields = ko.observableArray([]); // List of fields selected by user in the First List
	self.selectedTableFields = [];

	self.SelectedFields = ko.observableArray([]); // List of fields selected to show in the Second List
	self.SelectFields = ko.observableArray([]); // List of fields selected by user in the second list
	self.SelectedField = ko.observable();

	self.AdditionalSeries = ko.observableArray([]);
	self.ReportSeries = '';

	self.IncludeSubTotal = ko.observable(false);
	self.totalRowFormat = ko.observable('row');
	self.subTotalPerGroup = ko.observable(false);
	self.outerGroupLayout = ko.observable('separate');
	self.outerGroupPageBreak = ko.observable(false);
	self.defaultBandStyles = function () {
		return [
			{ backColor: '#1f4e79', fontColor: '#ffffff', border: 'none', borderColor: '', align: 'center', bold: true },
			{ backColor: '#dbe9f6', fontColor: '#000000', border: 'none', borderColor: '', align: 'center', bold: true },
			{ backColor: '', fontColor: '', border: 'none', borderColor: '', align: 'left', bold: true }
		];
	};
	self.markFormatDirty = function () {
		if (self._suppressReportChanged || self.executingReport || self.isExporting) return;
		if (self.ReportMode && self.ReportMode() && self.ReportMode().indexOf('export-') == 0) return;
		self.isDirty(true);
	};
	self.makeBandStyle = function (x) {
		var style = {
			backColor: ko.observable(x.backColor || ''),
			fontColor: ko.observable(x.fontColor || ''),
			border: ko.observable(x.border || 'none'),
			borderColor: ko.observable(x.borderColor || ''),
			align: ko.observable(x.align || 'left'),
			bold: ko.observable(x.bold !== false)
		};
		_.forEach(style, function (o) { o.subscribe(function () { self.markFormatDirty(); }); });
		return style;
	};
	self.outerGroupLayout.subscribe(function () { self.markFormatDirty(); });
	self.outerGroupPageBreak.subscribe(function () { self.markFormatDirty(); });
	self.bandStylePopup = ko.observable(null);
	self.headerStyle = {
		backColor: ko.observable(''),
		fontColor: ko.observable(''),
		border: ko.observable('none'),
		borderColor: ko.observable(''),
		align: ko.observable(''),
		bold: ko.observable(false)
	};
	self._loadingHeaderStyle = false;
	self.rowAlign = ko.observable('');
	self.rowBorder = ko.observable('none');
	self.rowBorderColor = ko.observable('');
	self.altRowBackColor = ko.observable('');
	self.altRowFontColor = ko.observable('');
	self.rowBackColor = ko.observable('');
	self.rowFontColor = ko.observable('');
	self.pageBackColor = ko.observable('');
	self.rowBackColor.subscribe(function (v) {
		if (self._loadingHeaderStyle) return;
		self.tableSettings().rowBackColor = v || null;
		self.markFormatDirty();
	});
	self.rowFontColor.subscribe(function (v) {
		if (self._loadingHeaderStyle) return;
		self.tableSettings().rowFontColor = v || null;
		self.markFormatDirty();
	});
	self.pageBackColor.subscribe(function (v) {
		if (self._loadingHeaderStyle) return;
		self.tableSettings().backColor = v || null;
		var data = self.ReportResult && self.ReportResult() ? self.ReportResult().ReportData() : null;
		if (data && data.BackColor) data.BackColor(v || null);
		self.markFormatDirty();
	});
	self.HideReportName = ko.observable(false);
	self._dateSlicerConfig = [];
	self.allFilters = function () {
		var list = [];
		var walk = function (groups) {
			_.forEach(groups, function (g) {
				_.forEach(g.Filters(), function (f) { list.push(f); });
				if (g.FilterGroups) walk(g.FilterGroups());
			});
		};
		walk(self.FilterGroups ? self.FilterGroups() : []);
		return list;
	};
	self.dateSlicerFilters = ko.pureComputed(function () {
		return _.filter(self.allFilters(), function (f) {
			var field = f.Field();
			return f.slicer && f.slicer() && field && ['Date', 'DateTime'].indexOf(field.fieldType) >= 0;
		}).slice(0, 1);
	});
	self.groupSlicerFields = ko.pureComputed(function () {
		return _.filter(self.SelectedFields ? self.SelectedFields() : [], function (f) {
			return f.groupSlicer && f.groupSlicer() && ['Date', 'DateTime'].indexOf(f.fieldType) >= 0 && f.selectedAggregate && (f.selectedAggregate() || '').indexOf('Group by') === 0 && f.visibleGroupSlicerOptions().length > 0;
		});
	});
	self.groupSlicerLabel = function (option) {
		return option.replace('Group by ', '');
	};
	self.hasSlicers = ko.pureComputed(function () {
		return self.dateSlicerFilters().length > 0 || self.groupSlicerFields().length > 0;
	});
	self.runWithoutSaving = function (keepDirty) {
		var wasSaving = self.SaveReport();
		self.SaveReport(false);
		if (keepDirty !== undefined) self.isDirty(keepDirty);
		var run = self.RunReport(false, true);
		var restore = function () {
			self.SaveReport(wasSaving);
			if (keepDirty !== undefined) self.isDirty(keepDirty);
		};
		if (run && run.always) run.always(restore);
		else restore();
	};
	self.applyDateSlicer = function (filter, option) {
		var wasDirty = self.isDirty();
		filter.Operator('range');
		filter.Value(option);
		if (filter.Apply) filter.Apply(true);
		self.runWithoutSaving(wasDirty);
	};
	self.HideReportName.subscribe(function () { self.markFormatDirty(); });
	_.forEach(['rowBorder', 'rowBorderColor', 'altRowBackColor', 'altRowFontColor'], function (key) {
		self[key].subscribe(function (v) {
			if (self._loadingHeaderStyle) return;
			self.tableSettings()[key] = v && v !== 'none' ? v : null;
			self.markFormatDirty();
		});
	});
	self.getTableStyleJson = function () {
		return JSON.stringify(_.assign(ko.toJS(self.headerStyle), {
			rowAlign: self.rowAlign(),
			rowBorder: self.rowBorder(),
			rowBorderColor: self.rowBorderColor(),
			altRowBackColor: self.altRowBackColor(),
			altRowFontColor: self.altRowFontColor(),
			rowBackColor: self.rowBackColor(),
			rowFontColor: self.rowFontColor()
		}));
	};
	// Colors as drawn on screen (theme CSS included), for exports that rebuild the table on the server
	self.getScreenTableStyle = function () {
		var out = {};
		try {
			// the same id can be rendered more than once; use the visible copy
			var body = _.find(document.querySelectorAll('[id="report-table-body' + self.ReportID() + '"]'), function (b) { return b.getClientRects().length > 0; });
			var table = body ? body.closest('table') : null;
			if (!table) return out;
			var parse = function (c) {
				var m = (c || '').match(/rgba?\(([^)]+)\)/);
				if (!m) return null;
				var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
				return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
			};
			var hex = function (c) {
				return c ? '#' + [c.r, c.g, c.b].map(function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }).join('') : '';
			};
			// background plus bootstrap's inset box-shadow stripes, blended up to the first opaque ancestor
			var bgOf = function (el) {
				var layers = [];
				for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
					var cs = getComputedStyle(e);
					if (/inset/.test(cs.boxShadow)) layers.push(parse(cs.boxShadow));
					var bg = parse(cs.backgroundColor);
					layers.push(bg);
					if (bg && bg.a >= 1) break;
				}
				var c = { r: 255, g: 255, b: 255, a: 1 };
				for (var i = layers.length - 1; i >= 0; i--) {
					var t = layers[i];
					if (!t || !t.a) continue;
					c = { r: t.r * t.a + c.r * (1 - t.a), g: t.g * t.a + c.g * (1 - t.a), b: t.b * t.a + c.b * (1 - t.a), a: 1 };
				}
				return hex(c);
			};
			var mode = function (list) {
				var counts = _.countBy(_.compact(list));
				return _.maxBy(_.keys(counts), function (k) { return counts[k]; }) || '';
			};
			var dataCells = function (tr) {
				return _.filter(tr.children, function (td) { return !td.querySelector('.fa-plus, .fa-minus') && td.textContent.trim() !== ''; });
			};
			var ths = _.filter(table.querySelectorAll('thead tr:first-child > th'), function (th) { return th.textContent.trim() !== ''; });
			if (ths.length) {
				out.backColor = mode(_.map(ths, bgOf));
				out.fontColor = mode(_.map(ths, function (th) { return hex(parse(getComputedStyle(th).color)); }));
				out.bold = parseInt(getComputedStyle(ths[0]).fontWeight) >= 600;
			}
			var rows = _.filter(body.children, function (tr) { return tr.getClientRects().length > 0 && !tr.querySelector('td[colspan]') && dataCells(tr).length > 0; });
			var rowStyle = function (tr) {
				var cells = dataCells(tr);
				return { back: mode(_.map(cells, bgOf)), font: mode(_.map(cells, function (td) { return hex(parse(getComputedStyle(td).color)); })) };
			};
			if (rows.length) {
				var r0 = rowStyle(rows[0]);
				out.rowBackColor = r0.back;
				out.rowFontColor = r0.font;
				if (rows.length > 1) {
					var r1 = rowStyle(rows[1]);
					out.altRowBackColor = r1.back;
					out.altRowFontColor = r1.font;
				}
				var cell = dataCells(rows[0])[Math.min(1, dataCells(rows[0]).length - 1)];
				var cs = getComputedStyle(cell);
				if (parseFloat(cs.borderBottomWidth) > 0) out.gridColor = hex(parse(cs.borderBottomColor));
				out.gridVertical = parseFloat(cs.borderLeftWidth) > 0 || parseFloat(cs.borderRightWidth) > 0;
			}
		} catch (e) { }
		return out;
	};
	// table style for Word: the report's own settings, falling back to what the screen shows
	self.getWordTableStyleJson = function () {
		var style = JSON.parse(self.getTableStyleJson());
		_.forEach(self.getScreenTableStyle(), function (v, k) {
			if (k === 'bold' || k === 'gridVertical' || k === 'gridColor') style[k] = v;
			else if (v && !style[k]) style[k] = v;
		});
		return JSON.stringify(style);
	};
	self.rowBorderCss = function () {
		var width = self.rowBorder() === 'thick' ? '2px' : self.rowBorder() === 'thin' ? '1px' : '';
		return width ? width + ' solid ' + (self.rowBorderColor() || '#000000') : '';
	};
	self.cellBack = function (item, index) {
		var own = ko.unwrap(item.backColor);
		var table = self.rowBackColor();
		if (own && own !== table) return own;
		var alt = self.altRowBackColor();
		return (alt && index % 2 === 1 ? alt : table) || '';
	};
	self.cellFont = function (item, index) {
		var own = ko.unwrap(item.fontColor);
		var table = self.rowFontColor();
		if (own && own !== table) return own;
		var alt = self.altRowFontColor();
		return (alt && index % 2 === 1 ? alt : table) || '';
	};
	self.rowAlign.subscribe(function (v) {
		if (self._loadingHeaderStyle) return;
		self.tableSettings().rowAlign = v || null;
		self.markFormatDirty();
	});
	var onHeaderChange = function (apply) {
		return function (v) {
			if (self._loadingHeaderStyle) return;
			apply(v);
			self.markFormatDirty();
		};
	};
	self.headerStyle.backColor.subscribe(onHeaderChange(function (v) {
		self.tableSettings().headerBackColor = v || null;
	}));
	self.headerStyle.fontColor.subscribe(onHeaderChange(function (v) {
		self.tableSettings().headerFontColor = v || null;
	}));
	self.headerStyle.bold.subscribe(onHeaderChange(function (v) {
		self.tableSettings().headerBold = v;
	}));
	self.headerStyle.align.subscribe(onHeaderChange(function (v) { self.tableSettings().headerAlign = v || null; }));
	self.headerStyle.border.subscribe(onHeaderChange(function (v) { self.tableSettings().headerBorder = v; }));
	self.headerStyle.borderColor.subscribe(onHeaderChange(function (v) { self.tableSettings().headerBorderColor = v || null; }));
	var dropTableColorCopies = function (tableColor, fieldKey) {
		var previous = null;
		tableColor.subscribe(function (v) { previous = v; }, null, 'beforeChange');
		tableColor.subscribe(function () {
			if (self._loadingHeaderStyle || !previous) return;
			_.forEach(self.SelectedFields(), function (f) {
				if (f[fieldKey] && (f[fieldKey]() || '').toLowerCase() === previous.toLowerCase()) f[fieldKey](null);
			});
		});
	};
	dropTableColorCopies(self.headerStyle.backColor, 'headerBackColor');
	dropTableColorCopies(self.headerStyle.fontColor, 'headerFontColor');
	dropTableColorCopies(self.rowBackColor, 'backColor');
	dropTableColorCopies(self.rowFontColor, 'fontColor');
	self.loadHeaderStyle = function () {
		var ts = self.tableSettings() || {};
		self._loadingHeaderStyle = true;
		self.headerStyle.backColor(ts.headerBackColor || '');
		self.headerStyle.fontColor(ts.headerFontColor || '');
		self.headerStyle.bold(ts.headerBold === true);
		self.headerStyle.align(ts.headerAlign || '');
		self.headerStyle.border(ts.headerBorder || 'none');
		self.headerStyle.borderColor(ts.headerBorderColor || '');
		self.rowAlign(ts.rowAlign || '');
		self.rowBorder(ts.rowBorder || 'none');
		self.rowBorderColor(ts.rowBorderColor || '');
		self.altRowBackColor(ts.altRowBackColor || '');
		self.altRowFontColor(ts.altRowFontColor || '');
		self.rowBackColor(ts.rowBackColor || '');
		self.rowFontColor(ts.rowFontColor || '');
		self.pageBackColor(ts.backColor || '');
		self._loadingHeaderStyle = false;
	};
	self.headerBorderCss = function () {
		var h = self.headerStyle;
		var width = h.border() === 'thick' ? '2px' : h.border() === 'thin' ? '1px' : '';
		return width ? width + ' solid ' + (h.borderColor() || '#000000') : '';
	};
	self.openStylePopup = function (title, style, event, reset, allowAuto, extra) {
		var target = event && event.currentTarget ? $(event.currentTarget).closest('td, th, .dr-nested-band, .dr-group-heading')[0] : null;
		var rect = target ? target.getBoundingClientRect() : { bottom: 100, right: 400 };
		var alignOptions = [{ text: 'Left', value: 'left', icon: 'fa-align-left' }, { text: 'Center', value: 'center', icon: 'fa-align-center' }, { text: 'Right', value: 'right', icon: 'fa-align-right' }];
		if (allowAuto) alignOptions.unshift({ text: 'Auto', value: '', icon: '' });
		var width = 264;
		var left = Math.min(rect.right - width, window.innerWidth - width - 8);
		self.bandStylePopup(_.assign({
			title: title,
			style: style,
			alignOptions: alignOptions,
			top: rect.bottom + window.scrollY + 6,
			left: Math.max(8, left) + window.scrollX,
			reset: reset,
			more: null,
			close: function () { self.bandStylePopup(null); }
		}, extra || {}));
	};
	self.openHeaderStyle = function (event) {
		self.openStylePopup('Column Headers', self.headerStyle, event, function () {
			self.headerStyle.backColor(''); self.headerStyle.fontColor(''); self.headerStyle.bold(false);
			self.headerStyle.align(''); self.headerStyle.border('none'); self.headerStyle.borderColor('');
		}, true);
	};
	self._closeStylePopupOnOutsideClick = function (e) {
		var host = self._stylePopupHost;
		if (!host || !self.bandStylePopup()) return;
		if (host.contains(e.target) || $(e.target).closest('.dr-band-edit, .dr-header-edit').length) return;
		self.bandStylePopup(null);
	};
	self._closeStylePopupOnScroll = function (e) {
		if (!self.bandStylePopup() || e.target === document || (self._stylePopupHost && self._stylePopupHost.contains(e.target))) return;
		self.bandStylePopup(null);
	};
	self.bandStylePopup.subscribe(function (popup) {
		var host = self._stylePopupHost;
		if (host) { ko.cleanNode(host); host.innerHTML = ''; }
		document.removeEventListener('mousedown', self._closeStylePopupOnOutsideClick, true);
		document.removeEventListener('scroll', self._closeStylePopupOnScroll, true);
		if (!popup) return;
		if (!host) {
			host = self._stylePopupHost = document.createElement('div');
			document.body.appendChild(host);
		}
		ko.renderTemplate('format-style-popup', popup, {}, host, 'replaceChildren');
		document.addEventListener('mousedown', self._closeStylePopupOnOutsideClick, true);
		document.addEventListener('scroll', self._closeStylePopupOnScroll, true);
	});
	self.outerGroupBandStyles = ko.observableArray(_.map(self.defaultBandStyles(), self.makeBandStyle));
	self.defaultGroupHeadingStyle = { backColor: '', fontColor: '', border: 'none', borderColor: '', align: 'left', bold: false };
	self.groupHeadingStyle = self.makeBandStyle(self.defaultGroupHeadingStyle);
	self.setGroupHeadingStyle = function (x) {
		var d = x || self.defaultGroupHeadingStyle, h = self.groupHeadingStyle;
		h.backColor(d.backColor || ''); h.fontColor(d.fontColor || ''); h.border(d.border || 'none');
		h.borderColor(d.borderColor || ''); h.align(d.align || 'left'); h.bold(d.bold === true);
	};
	self.groupHeadingCss = function () {
		var x = self.groupHeadingStyle;
		var width = x.border() === 'thick' ? '2px' : x.border() === 'thin' ? '1px' : '';
		return 'background-color: ' + (x.backColor() || 'transparent') + '; color: ' + (x.fontColor() || 'inherit') + '; font-weight: ' + (x.bold() ? '600' : 'normal') +
			'; text-align: ' + x.align() + ';' + (x.backColor() || width ? ' padding: 4px 8px;' : '') +
			(width ? ' border: ' + width + ' solid ' + (x.borderColor() || '#000000') + ';' : '');
	};
	self.editGroupHeadingStyle = function (data, event) {
		var first = self.OuterGroupColumns()[0];
		var field = first ? (_.find(self.SelectedFields(), function (f) { return first.fieldId && f.fieldId === first.fieldId; })
			|| _.find(self.SelectedFields(), function (f) { return f.fieldName === first.fieldName; })) : null;
		self.openStylePopup('Group Heading', self.groupHeadingStyle, event, function () { self.setGroupHeadingStyle(); }, false, {
			labelOption: first && first.showLabel ? first.showLabel : undefined,
			more: field && field.setupFieldOptions ? function () { self.bandStylePopup(null); field.setupFieldOptions(); } : null
		});
	};
	self.bandStyleFor = function (depth) {
		var list = self.outerGroupBandStyles();
		return list[Math.min(depth, list.length - 1)];
	};
	self.bandText = function (band) {
		return (band.showLabel && band.showLabel() ? band.label + ' - ' : '') + band.value;
	};
	self.bandCss = function (depth) {
		var x = self.bandStyleFor(depth);
		var width = x.border() === 'thick' ? '2px' : x.border() === 'thin' ? '1px' : '';
		return 'background-color: ' + (x.backColor() || 'var(--bs-body-bg)') + '; color: ' + (x.fontColor() || 'var(--bs-body-color)') + '; font-weight: ' + (x.bold() ? '600' : 'normal') +
			'; text-align: ' + x.align() + '; box-shadow: none;' + (depth === 0 ? ' font-size: 1.1em; padding: 10px;' : '') +
			(width ? ' border: ' + width + ' solid ' + (x.borderColor() || '#000000') + ';' : '');
	};
	self.editBandStyle = function (band, event) {
		var current = self.bandStylePopup();
		if (current && current.depth === band.depth) { self.bandStylePopup(null); return; }
		var list = self.outerGroupBandStyles();
		var last = ko.toJS(list[list.length - 1]);
		while (self.outerGroupBandStyles().length <= band.depth) self.outerGroupBandStyles.push(self.makeBandStyle(last));
		var field = _.find(self.SelectedFields(), function (f) { return band.fieldId && f.fieldId === band.fieldId; })
			|| _.find(self.SelectedFields(), function (f) { return f.fieldName === band.fieldName; });
		self.openStylePopup(band.label + ' Heading', self.outerGroupBandStyles()[band.depth], event, function () { self.resetBandStyle(band.depth); }, false, {
			depth: band.depth,
			labelOption: band.showLabel,
			more: field && field.setupFieldOptions ? function () { self.bandStylePopup(null); field.setupFieldOptions(); } : null
		});
	};
	self.resetBandStyle = function (depth) {
		var defaults = self.defaultBandStyles();
		var d = defaults[Math.min(depth, defaults.length - 1)];
		var x = self.outerGroupBandStyles()[depth];
		x.backColor(d.backColor); x.fontColor(d.fontColor); x.border(d.border); x.borderColor(d.borderColor); x.align(d.align); x.bold(d.bold);
	};
	self.IncludeColumnTotal = ko.observable(false);
	self.ShowUniqueRecords = ko.observable(false);
	self.ShowExpandOption = ko.observable(false);
	self.availableDataFilterIds = ko.observableArray([]);
	self.bypassEnabled = ko.observable(false);
	self.bypassMode = ko.observable("all"); // "all" | "specific"
	self.bypassSpecificIds = ko.observableArray([]);
	self.bypassSpecificIdsText = ko.computed({
		read: function () { return self.bypassSpecificIds().join(","); },
		write: function (val) { self.bypassSpecificIds(val.split(",").map(function (s) { return s.trim(); }).filter(Boolean)); }
	});
	self.bypassEnabled.subscribe(function (val) {
		if (val && self.adminMode() && self.availableDataFilterIds.peek().length === 0) {
			ajaxcall({
				url: (options.runReportApiUrl || '').replace('RunReportApi', 'GetDataFilterKeys'),
				type: 'GET'
			}).done(function (result) {
				if (result && result.d) result = result.d;
				self.availableDataFilterIds(result || []);
			});
		}
	});
	self.DontExecuteOnRun = ko.observable(false);
	self.AggregateReport = ko.observable(false);
	self.ShowFilterDetails = ko.observable(false);
	self.SortByField = ko.observable();
	self.SortDesc = ko.observable(false);
	self.EditFiltersOnReport = ko.observable(false);
	self.usingUserFilters = ko.observable(null);
	self.UseReportHeader = ko.observable(false);
	self.HideReportHeader = ko.observable(false);
	self.UseReportFooter = ko.observable(false);
	self.HideReportFooter = ko.observable(false);

	// Per-report header selection. ReportHeaderId references a shared named header (0 = use the
	// client/global default). UseCustomReportHeader stores a report-distinct header in the report
	// JSON (never written back to the shared header list, so editing it affects only this report).
	self.ReportHeaderId = ko.observable(0);
	self.UseCustomReportHeader = ko.observable(false);
	self.customReportHeaderHtml = ko.observable('');
	self.reportHeadersList = ko.observableArray([{ id: 0, label: 'Use default header' }, { id: -1, label: "Don't use a header" }]);
	// Choosing "Don't use a header" (-1) maps to the report's HideReportHeader flag; changing the
	// selection re-resolves the header immediately so the preview and Word/PDF export stay in sync.
	self.ReportHeaderId.subscribe(function (v) {
		self.HideReportHeader(v === -1);
		if (self.resolveReportHeaderPreview) { self.resolveReportHeaderPreview(); }
	});
	// Report-level footer on/off, surfaced as a friendly checkbox over the existing HideReportFooter flag.
	self.UseReportFooterInReport = ko.pureComputed({
		read: function () { return !self.HideReportFooter(); },
		write: function (v) { self.HideReportFooter(!v); }
	});
	self.maxRecords = ko.observable(false);
	self.changePageSize = ko.observable(false);
	self.noHeaderRow = ko.observable(false);
	self.noDashboardBorders = ko.observable(false);
	// dashboard widget frame: none (borderless), thin or thick, with an optional color; the fill is pageBackColor
	self.widgetBorder = ko.observable('');
	self.widgetBorderColor = ko.observable('');
	_.forEach([self.noDashboardBorders, self.widgetBorder, self.widgetBorderColor], function (o) { o.subscribe(function () { self.markFormatDirty(); }); });
	self.widgetBorderStyle = function () {
		if (self.noDashboardBorders()) return 'none';
		return self.widgetBorder() === 'thick' ? 'thick' : 'thin';
	};
	self.setWidgetBorder = function (style) {
		self.noDashboardBorders(style === 'none');
		self.widgetBorder(style === 'none' ? '' : style);
	};
	self.widgetBorderCss = function () {
		if (self.noDashboardBorders()) return 'none';
		var color = self.widgetBorderColor();
		if (self.widgetBorder() === 'thick') return '2px solid ' + (color || '#6c757d');
		return color ? '1px solid ' + color : '';
	};
	self.clearWidgetStyle = function () {
		self.setWidgetBorder('thin');
		self.widgetBorder('');
		self.widgetBorderColor('');
		self.pageBackColor('');
	};
	self.showPriorInKpi = ko.observable(false);
	self.OnlyTop = ko.observable();
	self.barChartHorizontal = ko.observable();
	self.pieChartDonut = ko.observable();
	self.lineChartArea = ko.observable();
	self.barChartStacked = ko.observable();
	self.comboChartType = ko.observable('bars');
	self.gaugeStyles = [
		{ value: 'gauge', text: 'Gauge' },
		{ value: 'half', text: 'Half Circle' },
		{ value: 'ring', text: 'Progress Ring' },
		{ value: 'bar', text: 'Progress Bar' }
	];
	self.gaugeOptions = {
		style: ko.observable('gauge'),
		min: ko.observable(0),
		max: ko.observable(100),
		showPercent: ko.observable(false)
	};
	self.funnelOptions = {
		sort: ko.observable('descending'),
		showPercent: ko.observable(false)
	};
	self.resetChartTypeOptions = function () {
		self.gaugeOptions.style('gauge');
		self.gaugeOptions.min(0);
		self.gaugeOptions.max(100);
		self.gaugeOptions.showPercent(false);
		self.funnelOptions.sort('descending');
		self.funnelOptions.showPercent(false);
	};
	self.loadChartTypeOptions = function (reportSettings) {
		self.resetChartTypeOptions();
		var g = reportSettings.gaugeOptions;
		if (g) {
			if (g.style) self.gaugeOptions.style(g.style);
			if (g.min !== undefined && g.min !== null && g.min !== '') self.gaugeOptions.min(g.min);
			if (g.max !== undefined && g.max !== null && g.max !== '') self.gaugeOptions.max(g.max);
			self.gaugeOptions.showPercent(g.showPercent === true);
		}
		var f = reportSettings.funnelOptions;
		if (f) {
			if (f.sort) self.funnelOptions.sort(f.sort);
			self.funnelOptions.showPercent(f.showPercent === true);
		}
	};
	self.DefaultPageSize = ko.observable(30);
	// Keeps a saved size that isn't one of the standard choices
	self.DefaultPageSizeOptions = ko.pureComputed(function () {
		var size = parseInt(self.DefaultPageSize());
		var list = [1, 10, 30, 50, 100, 150, 200, 500, 1000];
		return size && list.indexOf(size) < 0 ? _.sortBy(list.concat([size])) : list;
	});
	self.FilterGroups = ko.observableArray();
	self.PivotColumns = ko.observable();
	self.PivotColumnsWidth = ko.observable();
	self.ReportColumns = ko.observable();
	self.isModalOpen = ko.observable(false);
	self.cardView = ko.observable(false);
	self.dontGroupCustom = ko.observable(false);
	self.customJoins = ko.observableArray([]);
	self.selectedReport = self;
	self.detectedJoins = ko.observableArray([]);
	self.baseTableIdOverride = ko.observable(null);
	self.joinBaseTables = ko.observableArray([]);
	self.isDirty = ko.observable(false);
	self.activeDesign = ko.observable(options.reportMode !== 'subreport' && localStorage.getItem('reportLivePreview') === 'true');
	self.panels = new DesignerViewModel();
	self.selectMode = ko.observable(false);

	self.newReportJoinCondition = function (fieldName, joinFieldName) {
		return { fieldName: ko.observable(fieldName || ''), joinFieldName: ko.observable(joinFieldName || '') };
	};
	self.addReportJoinCondition = function (join) { join.conditions.push(self.newReportJoinCondition('', '')); };
	self.removeReportJoinCondition = function (join, c) { join.conditions.remove(c); };

	self.swapJoinDirection = function (join) {
		var swapped = {
			tableId: join.joinedTableId,
			tableName: join.joinedTableName,
			fieldName: join.joinFieldName,
			joinedTableId: join.tableId,
			joinedTableName: join.tableName,
			joinFieldName: join.fieldName,
			joinType: join.joinType,
			joinOrder: join.joinOrder,
			isForeignKey: join.isForeignKey,
			fieldId: join.fieldId,
			tableFields: join.joinedTableFields,
			joinedTableFields: join.tableFields,
			globalConditions: _.map(join.globalConditions || [], function (g) { return { fieldName: g.joinFieldName, joinFieldName: g.fieldName, removed: g.removed }; }),
			conditions: ko.observableArray(_.map(join.conditions ? join.conditions() : [], function (c) { return self.newReportJoinCondition(c.joinFieldName(), c.fieldName()); }))
		};

		var all = self.detectedJoins();
		var idx = all.indexOf(join);
		if (idx >= 0) {
			self.detectedJoins.splice(idx, 1, swapped);
		}

		// Refresh base tables list
		self._refreshJoinBaseTables();
	};

	self._refreshJoinBaseTables = function () {
		var tableMap = {};
		_.forEach(self.detectedJoins(), function (j) {
			if (j.tableId) tableMap[j.tableId] = j.tableName;
			if (j.joinedTableId) tableMap[j.joinedTableId] = j.joinedTableName;
		});
		// Also include tables from selected fields (covers base tables)
		_.forEach(self.SelectedFields(), function (f) {
			if (f.tableId && !tableMap[f.tableId]) tableMap[f.tableId] = f.tableName;
			// For FK fields, resolve the foreign table ID by looking up table name
			if (f.hasForeignKey && f.foreignTable) {
				var fkTableName = f.foreignTable.toLowerCase().indexOf(' as') > -1 ? f.foreignTable.split(' ')[0] : f.foreignTable;
				var fkTableObj = _.find(self.Tables(), function (t) { return t.tableName === fkTableName; });
				if (fkTableObj && !tableMap[fkTableObj.tableId]) {
					tableMap[fkTableObj.tableId] = fkTableObj.tableName;
				}
			}
		});
		var tables = [];
		_.forEach(tableMap, function (name, id) {
			tables.push({ id: parseInt(id), name: name });
		});
		tables.sort(function (a, b) { return a.name.localeCompare(b.name); });
		self.joinBaseTables(tables);
	};

	self.detectJoinsForReport = function () {
		// Collect unique tableIds from selected fields
		var tableIds = [];
		_.forEach(self.SelectedFields(), function (f) {
			if (f.tableId && tableIds.indexOf(f.tableId) === -1) {
				tableIds.push(f.tableId);
			}
		});

		if (tableIds.length < 2) {
			self.detectedJoins([]);
			toastr.info('This report uses only one table. No joins to configure.');
			return;
		}

		ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetRelationsForTables",
				model: JSON.stringify({
					tableIds: JSON.stringify(tableIds)
				})
			}
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }

			var existingOverrides = ko.toJS(self.customJoins());
			var seenPairs = {};
			var joins = [];

			// Add relation-based joins from API
			_.forEach(result, function (r) {
				var pairKey = Math.min(r.TableId, r.JoinedTableId) + '_' + Math.max(r.TableId, r.JoinedTableId);
				if (seenPairs[pairKey]) return;
				seenPairs[pairKey] = true;

				var existingOverride = _.find(existingOverrides, function (o) {
					return !o.isForeignKey &&
						((o.tableId === r.TableId && o.joinedTableId === r.JoinedTableId) ||
						 (o.tableId === r.JoinedTableId && o.joinedTableId === r.TableId));
				});

				// If override swapped direction, use its tableId/joinedTableId
				var tableId = r.TableId, joinedTableId = r.JoinedTableId;
				var tableName = r.TableName, joinedTableName = r.JoinedTableName;
				var fieldName = r.FieldName, joinFieldName = r.JoinFieldName;

				if (existingOverride) {
					tableId = existingOverride.tableId;
					joinedTableId = existingOverride.joinedTableId;
					tableName = existingOverride.tableName || r.TableName;
					joinedTableName = existingOverride.joinedTableName || r.JoinedTableName;
					fieldName = existingOverride.fieldName || r.FieldName;
					joinFieldName = existingOverride.joinFieldName || r.JoinFieldName;
				}

				var sameAsRelation = tableId === r.TableId;
				var sameCondition = function (saved, g) {
					var f = saved.tableId == tableId ? saved.fieldName : saved.joinFieldName;
					var jf = saved.tableId == tableId ? saved.joinFieldName : saved.fieldName;
					return (f || '').toLowerCase() === (g.fieldName || '').toLowerCase() && (jf || '').toLowerCase() === (g.joinFieldName || '').toLowerCase();
				};
				var globalConditions = [];
				var withConditions = r.JoinConditions ? r : _.find(result, function (o) {
					var eq = function (a, b) { return (a || '').toLowerCase() === (b || '').toLowerCase(); };
					return o.JoinConditions && ((o.TableId === r.TableId && o.JoinedTableId === r.JoinedTableId && eq(o.FieldName, r.FieldName) && eq(o.JoinFieldName, r.JoinFieldName))
						|| (o.TableId === r.JoinedTableId && o.JoinedTableId === r.TableId && eq(o.FieldName, r.JoinFieldName) && eq(o.JoinFieldName, r.FieldName)));
				});
				try { globalConditions = JSON.parse((withConditions && withConditions.JoinConditions) || '[]') || []; } catch (e) { }
				var savedConditions = existingOverride && existingOverride.conditions ? existingOverride.conditions : [];
				joins.push({
					tableId: tableId,
					joinedTableId: joinedTableId,
					tableFields: (sameAsRelation ? r.TableFields : r.JoinedTableFields) || [],
					joinedTableFields: (sameAsRelation ? r.JoinedTableFields : r.TableFields) || [],
					globalConditions: _.map(globalConditions, function (c) {
						var g = c.TableId == tableId ? { fieldName: c.FieldName, joinFieldName: c.JoinFieldName } : { fieldName: c.JoinFieldName, joinFieldName: c.FieldName };
						g.removed = ko.observable(!!(existingOverride && existingOverride.replaceConditions) && !_.some(savedConditions, function (s) { return sameCondition(s, g); }));
						return g;
					}),
					conditions: ko.observableArray(_.map(_.filter(savedConditions, function (s) {
						return !_.some(globalConditions, function (c) { return sameCondition(s, c.TableId == tableId ? { fieldName: c.FieldName, joinFieldName: c.JoinFieldName } : { fieldName: c.JoinFieldName, joinFieldName: c.FieldName }); });
					}), function (c) { return c.tableId == tableId ? self.newReportJoinCondition(c.fieldName, c.joinFieldName) : self.newReportJoinCondition(c.joinFieldName, c.fieldName); })),
					tableName: tableName,
					joinedTableName: joinedTableName,
					joinType: ko.observable(existingOverride ? existingOverride.joinType : r.JoinType),
					fieldName: fieldName,
					joinFieldName: joinFieldName,
					joinOrder: ko.observable(existingOverride && existingOverride.joinOrder != null ? existingOverride.joinOrder : r.JoinOrder),
					isForeignKey: false
				});
			});

			_.forEach(self.SelectedFields(), function (f) {
				if (f.hasForeignKey && !f.foreignFilterOnly && f.foreignTable) {
					var fkTableName = f.foreignTable.toLowerCase().indexOf(' as') > -1 ? f.foreignTable.split(' ')[0] : f.foreignTable;
					var alreadyCovered = _.find(joins, function (j) {
						return !j.isForeignKey &&
							((j.tableName === f.tableName && j.joinedTableName === fkTableName) ||
							 (j.tableName === fkTableName && j.joinedTableName === f.tableName));
					});
					if (alreadyCovered) return;

					var fkKey = 'fk_' + f.tableId + '_' + f.fieldId;
					if (seenPairs[fkKey]) return;
					seenPairs[fkKey] = true;

					var existingOverride = _.find(existingOverrides, function (o) {
						return o.isForeignKey && o.fieldId === f.fieldId;
					});
					joins.push({
						tableId: f.tableId,
						joinedTableId: 0,
						tableName: f.tableName,
						joinedTableName: f.foreignTable,
						joinType: ko.observable(existingOverride ? existingOverride.joinType : (f.foreignJoin || 'INNER')),
						fieldName: f.dbField ? f.dbField.replace(/[\[\]"]/g, '').split('.').pop() : '',
						joinFieldName: f.foreignKey || '',
						joinOrder: ko.observable(existingOverride && existingOverride.joinOrder != null ? existingOverride.joinOrder : joins.length),
						isForeignKey: true,
						fieldId: f.fieldId
					});
				}
			});

			// Sort by joinOrder
			joins.sort(function (a, b) { return a.joinOrder() - b.joinOrder(); });

			self.detectedJoins(joins);

			var hasCustomJoins = self.customJoins() && self.customJoins().length > 0;
			var firstField = self.SelectedFields()[0];
			var defaultBaseTableId = (hasCustomJoins && self.baseTableIdOverride()) ? self.baseTableIdOverride() : (firstField ? firstField.tableId : null);

			self._refreshJoinBaseTables();
			if (defaultBaseTableId != null) {
				self.baseTableIdOverride(parseInt(defaultBaseTableId));
			}

			$('#weightedmodal-configure-joins').modal('show');
		});
	};

	self.reportJoinSorted = function (args) {
		_.forEach(self.detectedJoins(), function (e, i) {
			e.joinOrder(i);
		});
	};

	self.saveCustomJoins = function () {
		var joins = _.map(self.detectedJoins(), function (j, i) {
			var obj = {
				tableId: j.tableId,
				joinedTableId: j.joinedTableId,
				joinType: j.joinType(),
				tableName: j.tableName,
				joinedTableName: j.joinedTableName,
				fieldName: j.fieldName,
				joinFieldName: j.joinFieldName,
				joinOrder: i,
				isForeignKey: j.isForeignKey || false
			};
			if (j.isForeignKey && j.fieldId) {
				obj.fieldId = j.fieldId;
			}
			if (!j.isForeignKey && j.conditions) {
				var added = _.filter(j.conditions(), function (c) { return c.fieldName() && c.joinFieldName(); });
				var kept = _.filter(j.globalConditions || [], function (g) { return !g.removed(); });
				if (added.length || kept.length < (j.globalConditions || []).length) {
					obj.replaceConditions = true;
					obj.conditions = _.map(kept, function (g) { return { tableId: j.tableId, fieldName: g.fieldName, joinedTableId: j.joinedTableId, joinFieldName: g.joinFieldName }; })
						.concat(_.map(added, function (c) { return { tableId: j.tableId, fieldName: c.fieldName(), joinedTableId: j.joinedTableId, joinFieldName: c.joinFieldName() }; }));
				}
			}
			return obj;
		});
		self.customJoins(joins);
		self.baseTableIdOverride(self.baseTableIdOverride());
		$('#weightedmodal-configure-joins').modal('hide');
		toastr.success('Join overrides applied to this report.');
	};

	self.clearCustomJoins = function () {
		self.customJoins([]);
		self.detectedJoins([]);
		self.baseTableIdOverride(null);
		$('#weightedmodal-configure-joins').modal('hide');
		toastr.info('Join overrides cleared. Using global join settings.');
	};

	$(document).on('shown.bs.modal', '.modal', function (e) {
		if (options.reportWizard && options.reportWizard.is(e.target)) {
			self.isModalOpen(true);
		}
	});

	$(document).on('hidden.bs.modal', '.modal', function (e) {
		if (options.reportWizard && options.reportWizard.is(e.target)) {
			self.isModalOpen(false);
		}
	});

	self.activeDesign.subscribe(function (newValue) {
		if (options.reportMode !== 'subreport') {
			localStorage.setItem('reportLivePreview', newValue ? 'true' : 'false');
		}
		if (newValue) {
			self.setupActiveDesignCheck();
		} else {
			self.destroyActiveDesignCheck();
		}
	})

	self.isModalOpen.subscribe(function (newValue) {
		if (newValue) {
			self.setupDirtyCheck();
		} else {
			self.destroyDirtyCheck();
		}
	})

	self.activeDesignRunning = false;
	self._reportChangedTimer = null;
	self.isExporting = false;
	self.reportChanged = function () {
		if (self._suppressReportChanged || self._suppressLinkedNavRun || self.executingReport || self.isExporting) return;
		if (self.ReportMode() && self.ReportMode().indexOf('export-') == 0) return;
		self.isDirty(true);
		if (self.activeDesign() && self.isModalOpen()) {
			if (self.activeDesignRunning) return;
			if (self._reportChangedTimer) clearTimeout(self._reportChangedTimer);
			self._reportChangedTimer = setTimeout(function () {
				if (self.activeDesignRunning || self.executingReport) return;
				self.activeDesignRunning = true;
				self.RunReport(false, true);
			}, 500);
		}
	}
	self.sortFolders = function () {
		var sorted = _.sortBy(self.Folders(), function (f) {
			return (f.FolderName || '').toLowerCase();
		});
		self.Folders(sorted);  
		self.allFolders = sorted;
	};
	self.FilterGroups.subscribe(function (newArray) {
		if (newArray && newArray.length == 0) {
			self.FilterGroups.push(new filterGroupViewModel({ isRoot: true, parent: self, options: options }));
		}
	});
	self.toggleFavorite = function (report) {
		ajaxcall({
			url: options.apiUrl,
			data: {
				method: report.isFavorite() ? '/ReportApi/RemoveFavorite' : '/ReportApi/AddFavorite',
				model: JSON.stringify({ adminMode: self.adminMode(), reportId: report.reportId, userId: self.currentUserId })
			},
		}).done(function (result) {
			if (result.d) result = result.d;
			var action = report.isFavorite() ? 'removed' : 'added';
			toastr.success(`Report ${action} to favorites`)
			report.isFavorite(!report.isFavorite());
		});
	};
	self.onlyFavorites.subscribe(function (newValue) {
		self.LoadAllSavedReports();
	});
	self.addSortField = function (fieldId, sort) {
		var newField = {
			sortByFieldId: ko.observable(fieldId),
			sortDesc: ko.observable(sort === true ? true : false),
			remove: function () {
				self.SortFields.remove(newField);
			}
		}
		self.SortFields.push(newField);
	}
	self.SortFields = ko.observableArray([]);
	self.FilterGroups([]);

	self.SaveReport = ko.observable(true);
	self.ShowDataWithGraph = ko.observable(true);
	self.ShowOnDashboard = ko.observable(false);
	self.isSubReportOnly = ko.observable(false);
	self.ShowAdminOnly = ko.observable(false);
	self.toggleIsSubReportOnly = function () {
		var reportId = self.ReportID();
		if (!reportId) return;
		var newVal = self.isSubReportOnly();
		if (newVal && self.scheduleBuilder) {
			self.scheduleBuilder.clear();
		}
		ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/UpdateSubReportOnly",
				model: JSON.stringify({ reportId: reportId, isSubReportOnly: newVal, adminMode: self.adminMode() })
			}
		}).done(function () {
			var report = _.find(self.SavedReports(), { reportId: reportId });
			if (report && report.isSubReportOnly) report.isSubReportOnly(newVal);
			toastr.success(newVal ? 'Report marked as sub report only' : 'Report is now a regular report');
		});
	};

	self.ReportMode = ko.observable(options.reportMode || "start");
	self.Folders = ko.observableArray();
	self.rootFolders = ko.observableArray();
	self.SavedReports = ko.observableArray(options.savedReports || []);
	self.SelectedFolder = ko.observable(null); // Folder selected in start
	self.CanSaveReports = ko.observable(true);
	self._cansavereports = true;
	self.CanManageFolders = ko.observable(true);
	self.CanEdit = ko.observable(true);
	self.canSaveCurrentReport = ko.computed(function () {
		if (self.CanSaveReports()) return true;
		return (self.ReportID() || 0) > 0 && self.CanEdit();
	});
	self.useReportHeader = ko.observable(false);
	self.useReportFooter = ko.observable(false);
	self.searchReports = ko.observable();
	self.reportHtml = ko.observable();

	self.reportHtml.subscribe(function (newValue) {
		if (newValue && newValue != 'undefined') {
			self.reportChanged();
		}
	})

	const styleMixed = ["#c8d8e4", "#e4d8c8", "#d8e4c8", "#e4c8d8", "#c8e4d8","#d8c8e4", "#e4c8c8", "#c8e4e4", "#e4e4c8", "#d8e4e4","#c8d8d8", "#d8c8c8", "#c8c8e4", "#e4d8d8", "#d8d8c8","#c8d8e4", "#e4c8e4", "#d8e4d8", "#e4d8e4", "#d8d8e4","#e4e4d8", "#c8e4c8", "#e4c8d8", "#d8c8d8", "#c8e4e4"];
	const styleMixedBright = ["#fff", "#ff9999", "#99ff99", "#9999ff", "#ffff99", "#99ffff", "#ff99ff", "#d9d9d9", "#b3b3ff", "#ffb3b3", "#b3ffb3", "#ffcc66", "#ccff66", "#66ffcc", "#66ccff", "#cc66ff", "#ff6666", "#66ff66", "#6666ff", "#ffff66", "#66ffff"];
	const styleGray = ["#f0f0f0", "#e0e0e0", "#d1d1d1", "#c2c2c2", "#b3b3b3","#a4a4a4", "#959595", "#868686", "#777777", "#686868","#595959", "#4a4a4a", "#3b3b3b", "#2c2c2c", "#1d1d1d","#0e0e0e", "#0f0f0f", "#1e1e1e", "#2d2d2d", "#3c3c3c","#4b4b4b", "#5a5a5a", "#696969", "#787878", "#878787"];
	const styleBlue = ["#e6f7ff", "#cceeff", "#b3e6ff", "#99ddff", "#80d4ff","#66ccff", "#4dc3ff", "#33bbff", "#1ab2ff", "#00aaff","#0099e6", "#0088cc", "#0077b3", "#006699", "#005580","#004466", "#00334d", "#002233", "#00111a", "#000000","#0033ff", "#0044ff", "#0055ff", "#0066ff", "#0077ff"];
	const styleGreen = ["#e9f7e9", "#d3efd3", "#bde6bd", "#a7dea7", "#90d690","#7acf7a", "#64c764", "#4dbf4d", "#36b736", "#20b020","#1fa01f", "#1e8f1e", "#1d7f1d", "#1c6e1c", "#1b5e1b","#1a4d1a", "#194d19", "#183c18", "#172c17", "#161b16","#150a15", "#140014", "#130013", "#120012", "#110011"];
	const styleRed = ["#ffe6e6", "#ffcccc", "#ffb3b3", "#ff9999", "#ff8080", "#ff6666", "#ff4d4d", "#ff3333", "#ff1a1a", "#ff0000", "#e60000", "#cc0000", "#b30000", "#990000", "#800000", "#660000", "#4d0000", "#330000", "#1a0000", "#000000", "#ff3333", "#ff4040", "#ff4d4d", "#ff5959", "#ff6666"];
	const styleYellow = ["#ffffe6", "#ffffcc", "#ffffb3", "#ffff99", "#ffff80", "#ffff66", "#ffff4d", "#ffff33", "#ffff1a", "#ffff00", "#ffff33", "#ffff47", "#ffff5c", "#ffff70", "#ffff85"];
	const styleOrange = ["#fff5e6", "#ffebcc", "#ffe0b3", "#ffd699", "#ffcc80", "#ffc266", "#ffb84d", "#ffad33", "#ffa31a", "#ff9900", "#e68a00", "#cc7a00", "#b36b00", "#995c00", "#804d00", "#664000", "#4d3300", "#332600", "#1a1900", "#000000", "#ffad33", "#ffb347", "#ffb85c", "#ffbd70", "#ffc285"];

	self.tableStyles = ko.observableArray([
		{ name: 'Default', headerBg: '#fff', rowBg: '#FFFFFF', altRowBg: '#F4F4F4', textColor: '#000000', colorscheme: 'default' },
		{ name: 'Modern', headerBg: '#CFE2F3', rowBg: '#FFFFFF', altRowBg: '#DEEBF7', textColor: '#000000', colorscheme: 'style-blue' },
		{ name: 'Warm', headerBg: '#F9CB9C', rowBg: '#FFFFFF', altRowBg: '#FCE5CD', textColor: '#000000', colorscheme: 'style-orange' },
		{ name: 'Cool', headerBg: '#A2C4C9', rowBg: '#c8d8d8', altRowBg: '#d8e4e4', textColor: '#000000', colorscheme: 'style-mixed' },
		{ name: 'Vibrant', headerBg: '#C27BA0', rowBg: '#FFFFFF', altRowBg: '#D5A6BD', textColor: '#FFFFFF', colorscheme: 'style-mixed-bright' }
	]);

	self.colorScheme = ko.observableArray([]);
	self.selectedStyle = ko.observable('default');
	self.selectedTableStyle = ko.observable(self.tableStyles()[0]);
	self.dropdownOpen = ko.observable(false);

	self.toggleDropdown = function () {
		self.dropdownOpen(!self.dropdownOpen());
	};

	self.selectStyle = function (style) {
		self.selectedTableStyle(style);
		self.selectedStyle(style.colorscheme);
		self.dropdownOpen(false);
	};

	self.colorSchemeDisplay = function (colorScheme, name) {
		var $table = $('<div class="color-table">'+ name + '&nbsp;</div>');
		colorScheme.slice(1, 10).forEach(function (color) {
			$table.append('<div class="color-cell" style="background-color:' + color + ';"></div>');
		});
		return $table;
	}

	self.colorSchemes = [{
		id: 'default',
		text: 'Default',
		colors: [],
		html: '<div class="color-table">Default</div>'
	}, {
		id: 'style-mixed',
		text: 'Mixed',
		colors: styleMixed,
		html: this.colorSchemeDisplay(styleMixed, 'Mixed')
	}, {
		id: 'style-mixed-bright',
		text: 'Bright',
		colors: styleMixedBright,
		html: this.colorSchemeDisplay(styleMixedBright, 'Bright')
	}, {
		id: 'style-gray',
		text: 'Gray',
		colors: styleGray,
		html: this.colorSchemeDisplay(styleGray, 'Gray')
	}, {
		id: 'style-blue',
		text: 'Blue',
		colors: styleBlue,
		html: this.colorSchemeDisplay(styleBlue, 'Blue')
	}, {
		id: 'style-green',
		text: 'Green',
		colors: styleGreen,
		html: this.colorSchemeDisplay(styleGreen, 'Green')
	}, {
		id: 'style-red',
		text: 'Red',
		colors: styleRed,
		html: this.colorSchemeDisplay(styleRed, 'Red')
	}, {
		id: 'style-orange',
		text: 'Orange',
		colors: styleOrange,
		html: this.colorSchemeDisplay(styleOrange, 'Orange')
	}];

	self.selectedStyle.subscribe(function (x) {
		switch (x) {
			case 'style-gray': self.colorScheme(styleGray); break;
			case 'style-blue': self.colorScheme(styleBlue); break;
			case 'style-red': self.colorScheme(styleRed); break;
			case 'style-orange': self.colorScheme(styleOrange); break;
			case 'style-green': self.colorScheme(styleGreen); break;
			case 'style-yellow': self.colorScheme(styleYellow); break;
			case 'style-mixed': self.colorScheme(styleMixed); break;
			case 'style-mixed-bright': self.colorScheme(styleMixedBright); break;
			default:
				delete self.chartOptions().colors;
				self.chartOptions().backgroundColor = '#fff';
				self.colorScheme([]);
				break;
		}
	});

	self.colorScheme.subscribe(function (x) {
		self.DrawChart();
	});

	self.SavedReports.subscribe(function (x) {
		if (self.ReportID()) {
			var match = _.find(x, { reportId: self.ReportID() }) || { canEdit: false };
			self.CanEdit(match.canEdit || self.adminMode());
		}
	});
	self.isExpanded = ko.observable(false);
	self.toggleExpand = function () {
		self.isExpanded(!self.isExpanded());

		if (self.isExpanded()) {
			self.removeZoomDashboard();
		} else {
			self.applyZoomDashboard();
			$('.report-expanded-scroll').css('height', 'auto');
		}
		self.DrawChart();
	}
	self.removeZoomDashboard = function () {
		const grid = document.querySelector('.grid-stack:not(.dash-preview-grid)');
		if (grid) grid.style.transform = 'none';
	};

	self.applyZoomDashboard = function () {
		const grid = document.querySelector('.grid-stack:not(.dash-preview-grid)');
		if (grid) {
			grid.style.transform = `scale(0.9)`;
			grid.style.transformOrigin = 'top center';
		}
	};

	self.fieldFormatTypes = ['Auto', 'Number', 'Decimal', 'Currency', 'Percentage', 'Date', 'Date and Time', 'Time', 'String'];
	self.decimalFormatTypes = ['Number', 'Decimal', 'Currency', 'Percentage'];
	self.dateFormats = ['United States', 'United Kingdom', 'New Zealand', 'France', 'German', 'Spanish', 'Chinese', 'Custom'];
	self.currencyFormats = [
		{ value: '$', display: 'USD ($)' },
		{ value: '€', display: 'EUR (€)' },
		{ value: '£', display: 'Pound (£)' },
		{ value: '₹', display: 'Indian Rupee (₹)' },
		{ value: 'Rs', display: 'Rupee (Rs)' }
	];
	self.dateFormatTypes = ['Date', 'Date and Time', 'Time'];
	self.fieldAlignments = ['Auto', 'Left', 'Right', 'Center'];
	self.designingHeader = ko.observable(false);
	self.headerDesigner = new headerDesigner({
		apiUrl: options.apiUrl,
		isExpanded: self.isExpanded,
		isAdmin: function () { return self.adminMode(); },
		clientIdOptions: function () { return self.clientIdOptions ? self.clientIdOptions() : []; },
		clientIdLabel: function () { return self.clientIdLabelText ? self.clientIdLabelText() : 'Client Id'; },
		userClientId: options.userSettings ? options.userSettings.clientId : ''
	});
	self.designingFooter = ko.observable(false);
	self.footerDesigner = new footerDesigner({
		apiUrl: options.apiUrl,
		isExpanded: self.isExpanded,
		isAdmin: function () { return self.adminMode(); },
		clientIdOptions: function () { return self.clientIdOptions ? self.clientIdOptions() : []; },
		clientIdLabel: function () { return self.clientIdLabelText ? self.clientIdLabelText() : 'Client Id'; },
		userClientId: options.userSettings ? options.userSettings.clientId : ''
	});
	self.dateFormatMappings = {
		'United States': 'mm/dd/yy',
		'United Kingdom': 'dd/mm/yy',
		'New Zealand': 'dd/mm/yy',
		'France': 'dd/mm/yy',
		'German': 'dd.mm.yy',
		'Spanish': 'dd/mm/yy',
		'Chinese': 'yy/mm/dd'
	};

	self.closeHeaderDesigner = function () {
		if (!self.designingHeader()) return;
		confirmDiscardChanges(self.headerDesigner, function () { self.designingHeader(false); });
	};
	self.closeFooterDesigner = function () {
		if (!self.designingFooter()) return;
		confirmDiscardChanges(self.footerDesigner, function () { self.designingFooter(false); });
	};
	self.headerPanelOpen = ko.pureComputed({
		read: function () { return self.designingHeader(); },
		write: function (v) { if (v) self.designingHeader(true); else self.closeHeaderDesigner(); }
	});
	self.footerPanelOpen = ko.pureComputed({
		read: function () { return self.designingFooter(); },
		write: function (v) { if (v) self.designingFooter(true); else self.closeFooterDesigner(); }
	});

	self.initHeaderDesigner = function (executeMode) {
		self.designingFooter(false);
		self.headerDesigner.init(executeMode);
		self.designingHeader(true);
	}

	self.initFooterDesigner = function (executeMode) {
		self.designingHeader(false);
		self.footerDesigner.init(executeMode);
		self.designingFooter(true);
	}

	// Loads the named headers a report can pick from (the session client's headers + globals).
	self.loadReportHeadersList = function () {
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetReportHeadersList",
				model: JSON.stringify({ includeGlobal: true })
			}
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			var list = [{ id: 0, label: 'Use default header' }];
			(result.headers || []).forEach(function (h) {
				list.push({ id: h.id, label: (h.name || 'Untitled') + (h.isDefault ? ' (Default)' : '') + (h.clientId ? ' [' + h.clientId + ']' : '') });
			});
			list.push({ id: -1, label: "Don't use a header" });
			self.reportHeadersList(list);
		});
	};

	// Resolves the header this report should use into headerDesigner.headerHtml (the single source read
	// by the preview, print and export paths). Handles: don't-use (Hide) -> none; custom (legacy, no
	// longer exposed in UI but honored if set) -> verbatim; otherwise the chosen header id is resolved
	// server-side (chosen -> client default -> global default). Does NOT depend on the stale
	// useReportHeader flag and does NOT require the admin Summernote editor to exist.
	self.resolveReportHeaderPreview = function () {
		var resolved = $.Deferred().resolve().promise();
		if (!self.headerDesigner) return resolved;

		if (self.HideReportHeader() || self.ReportHeaderId() === -1) {
			self.useReportHeader(false);
			self.headerDesigner.UseReportHeader(false);
			self.headerDesigner.headerHtml('');
			return resolved;
		}
		if (self.UseCustomReportHeader()) {
			self.syncCustomHeaderFromEditor();
			self.useReportHeader(true);
			self.headerDesigner.UseReportHeader(true);
			self.headerDesigner.headerHtml(self.customReportHeaderHtml() || '');
			return resolved;
		}

		var chosenId = self.ReportHeaderId() > 0 ? self.ReportHeaderId() : 0;
		self.headerDesigner.reportHeaderId(chosenId);
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetReportHeader",
				model: JSON.stringify({ reportHeaderId: chosenId })
			}
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			var enabled = result.useReportHeader !== false;
			self.useReportHeader(enabled);
			self.headerDesigner.UseReportHeader(enabled);
			self.headerDesigner.IncludeOnEveryPage(result.includeOnEveryPage === true);
			self.headerDesigner.headerHtml(decodeURIComponent(result.headerJson || ''));
		});
	};

	// Called on run/print/export to make sure the chosen header is applied.
	self.initReportHeaderForRun = function () {
		self.syncCustomHeaderFromEditor();
		return self.resolveReportHeaderPreview();
	}

	// The custom-header editor renders in whichever design area is active (classic or live-preview).
	// We track the specific instance we initialized so save/run can read its latest content.
	self.$customHeaderEditor = null;

	// Reads the latest Summernote content into the observable. Called before save/run so a just-typed
	// edit (whose change event may not have fired yet) isn't lost.
	self.syncCustomHeaderFromEditor = function () {
		if (!self.UseCustomReportHeader() || !self.$customHeaderEditor) return;
		try {
			if (self.$customHeaderEditor.next('.note-editor').length) {
				self.customReportHeaderHtml(self.$customHeaderEditor.summernote('code'));
			}
		} catch (e) { }
	};

	// Lazily builds the per-report custom-header Summernote editor and keeps the observable in sync.
	self.toggleCustomReportHeader = function () {
		if (self.UseCustomReportHeader()) {
			// Pick the editor in the visible design area (its textarea is visible until summernote hides it).
			var $el = $('.report-custom-header-editor').filter(':visible').first();
			if (!$el.length) $el = $('.report-custom-header-editor').filter(function () { return $(this).next('.note-editor').is(':visible'); }).first();
			if (!$el.length) $el = $('.report-custom-header-editor').first();
			if (!$el.length) return;
			if (!$el.next('.note-editor').length) {
				$el.summernote({
					height: 150,
					toolbar: [
						['style', ['style']],
						['font', ['bold', 'italic', 'underline', 'clear']],
						['fontname', ['fontname', 'fontsize']],
						['color', ['color']],
						['para', ['ul', 'ol', 'paragraph']],
						['table', ['table']],
						['insert', ['link', 'picture', 'hr']],
						['view', ['fullscreen', 'codeview']]
					],
					tableresize: true
				});
				$el.off('summernote.change.rpthdr').on('summernote.change.rpthdr', function () {
					self.customReportHeaderHtml($el.summernote('code'));
				});
			}
			self.$customHeaderEditor = $el;
			$el.summernote('code', self.customReportHeaderHtml() || '');
		} else {
			// Capture the latest content before the editor is hidden.
			self.syncCustomHeaderFromEditor();
		}
	}

	// Substitute header/footer system placeholders for on-screen display.
	self.substituteReportPlaceholders = function (html) {
		if (html == null) return '';
		var userName = self.currentUserName || self.currentUserId || '';
		var userRoles = self.currentUserRole || '';
		var locale = self.resolveDateLocale ? self.resolveDateLocale() : 'en-US';
		var now = new Date();
		var dateStr = now.toLocaleDateString(locale);
		var timeStr = now.toLocaleTimeString(locale);
		var nowStr = dateStr + ' ' + timeStr;
		var curPage = (self.pager && self.pager.currentPage) ? self.pager.currentPage() : 1;
		var totPages = (self.pager && self.pager.pages) ? (self.pager.pages() || 1) : 1;
		var reportName = (self.ReportName && self.ReportName()) ? self.ReportName() : '';
		return String(html)
			.replace(/\{page\.number\}/g, curPage)
			.replace(/\{page\.total\}/g, totPages)
			.replace(/\{current\.user\.roles\}/g, userRoles)
			.replace(/\{current\.user\}/g, userName)
			.replace(/\{current\.datetime\}/g, nowStr)
			.replace(/\{current\.date\}/g, dateStr)
			.replace(/\{current\.time\}/g, timeStr)
			.replace(/\{report\.name\}/g, reportName);
	};

	self.resolveDateLocale = function () {
		var name = (self.appSettings && self.appSettings.defaultDateFormat) || 'United States';
		switch (name) {
			case 'United Kingdom': return 'en-GB';
			case 'New Zealand': return 'en-NZ';
			case 'France': return 'fr-FR';
			case 'German': return 'de-DE';
			case 'Spanish': return 'es-ES';
			case 'Chinese': return 'zh-CN';
			default: return 'en-US';
		}
	};

	self.layout = ko.observable('list');
	self.toggleLayout = function (data, event) {
		var selectedLayout = event.currentTarget.title.includes("List") ? "list" : "icons";
		self.layout(selectedLayout);
		localStorage.setItem("layoutPreference", selectedLayout);
	};

	var savedLayout = localStorage.getItem("layoutPreference");
	if (savedLayout) {
		self.layout(savedLayout);
	}

	self.buildCombinations = function (arrays, combine, finalList) {
		var _this = this;
		combine = combine || [];
		finalList = finalList || [];

		if (!arrays.length) {
			finalList.push(combine);
		} else {
			_.forEach(arrays[0], function (x) {
				var nextArrs = arrays.slice(1);
				var copy = combine.slice();
				copy.push(x);
				self.buildCombinations(nextArrs, copy, finalList);
			});
		}
		return finalList;
	}

	function computeAggregateValue(aggregate, fieldName, rows) {
		var values = [], strValues = [];
		_.forEach(rows, function (row) {
			var item = _.find(row.Items, function (i) {
				return (i.Column.ColumnName || i.Column.fieldName) === fieldName;
			});
			if (item) {
				var n = parseFloat(item.Value);
				if (!isNaN(n)) values.push(n);
				strValues.push(item.Value);
			}
		});
		switch (aggregate) {
			case 'Count': return rows.length;
			case 'Count Distinct': return _.uniq(strValues).length;
			case 'Average': return values.length ? _.mean(values) : 0;
			case 'Max': return values.length ? _.max(values) : '';
			case 'Min': return values.length ? _.min(values) : '';
			default: return _.sum(values);
		}
	}

	self.outerGroupData = ko.observableArray();
	self.perGroupSubTotals = ko.computed(function () {
		if (!self.subTotalPerGroup() || !self.IncludeSubTotal()) return [];
		var groups = self.outerGroupData();
		var subTotalTemplate = self.ReportResult().SubTotals();
		if (subTotalTemplate.length === 0 || groups.length === 0) return [];
		var templateItems = subTotalTemplate[0].Items;
		return _.map(groups, function (group) {
			return _.filter(_.map(templateItems, function (templateItem) {
				var emptyItem = { Column: templateItem.Column, Value: '', formattedVal: '', _showInTotalRow: false, _dontSubtotal: false, outerGroup: templateItem.outerGroup };
				if ((templateItem.outerGroup && templateItem.outerGroup()) || templateItem.aggregateFunction == 'Outer Group') return null;
				if (templateItem._showInTotalRow === false) return emptyItem;
				var colName = templateItem.Column.ColumnName;
				var field = _.find(self.SelectedFields(), function (f) {
					return (f.fieldDbName || f.fieldName) === colName;
				});
				if (field && field.dontSubTotal && field.dontSubTotal()) return emptyItem;
				var agg = (field && field.totalRowAggregate) ? field.totalRowAggregate() : 'Sum';
				var value = computeAggregateValue(agg, colName, group.rows);
				// Apply field formatting
				var formattedValue = value;
				if (field) {
					var fmt = field.fieldFormat ? field.fieldFormat() : null;
					var decimals = field.decimalPlaces ? (parseInt(field.decimalPlaces()) || 2) : 2;
					var currSym = field.currencyFormat ? (field.currencyFormat() || '$') : '$';
					var numVal = parseFloat(value);
					if (!isNaN(numVal)) {
						if (fmt === 'Currency') {
							formattedValue = currSym + numVal.toFixed(decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
						} else if (fmt === 'Decimal') {
							formattedValue = numVal.toFixed(decimals);
						} else if (fmt === 'Integer') {
							formattedValue = Math.round(numVal).toString();
						} else if (fmt === 'Number' || fmt === 'Double') {
							formattedValue = numVal.toLocaleString();
						}
					}
				}
				return {
					Column: templateItem.Column,
					Value: value,
					formattedVal: formattedValue,
					_showInTotalRow: true,
					outerGroup: templateItem.outerGroup
				};
			}), function (x) { return x !== null; });
		});
	});

	self.ReportResult = ko.observable({
		HasError: ko.observable(false),
		ReportDebug: ko.observable(false),
		Exception: ko.observable(),
		Warnings: ko.observable(),
		ReportSql: ko.observable(),
		ReportData: ko.observable(null),
		SubTotals: ko.observableArray([]),
		outerGroupData: ko.computed(function () {
			return self.outerGroupData();
		}),
		perGroupSubTotals: ko.computed(function () {
			return self.perGroupSubTotals ? self.perGroupSubTotals() : [];
		})
	});

	self.OuterGroupColumns = ko.observableArray([]);
	self.OuterGroupData = ko.computed(function () {
		var groupColumns = self.OuterGroupColumns();
		var reportData = self.ReportResult().ReportData();

		if (!reportData) return [];
		if (groupColumns.length === 0) {
			return [{
				display: '',
				rows: reportData.Rows
			}];
		}

		var rows = reportData.Rows;
		if (self.outerGroupLayout() === 'nested') {
			var levels = _.sortBy(groupColumns, 'fieldIndex');
			var pageBreak = self.outerGroupPageBreak();
			var nestedGroups = [], pendingBands = [];
			var walk = function (list, depth) {
				if (depth >= levels.length) {
					nestedGroups.push({ display: '', bands: pendingBands, rows: list });
					pendingBands = [];
					return;
				}
				var col = levels[depth];
				var buckets = [], byValue = {};
				_.forEach(list, function (row) {
					var value = row.Items[col.fieldIndex].FormattedValue;
					var key = '$' + value;
					if (!byValue[key]) {
						byValue[key] = { value: value, rows: [] };
						buckets.push(byValue[key]);
					}
					byValue[key].rows.push(row);
				});
				_.forEach(buckets, function (bucket, index) {
					pendingBands.push({
						value: bucket.value,
						label: ko.unwrap(col.fieldLabel) || col.fieldName,
						fieldId: col.fieldId,
						fieldName: col.fieldName,
						showLabel: col.showLabel,
						depth: depth,
						vm: self,
						pageBreak: pageBreak && depth === 0 && (index > 0 || nestedGroups.length > 0)
					});
					walk(bucket.rows, depth + 1);
				});
			};
			walk(reportData.Rows, 0);
			return nestedGroups;
		}

		var groups = {};

		_.forEach(rows, function (row) {

			var keyParts = [];
			var displayParts = [];

			_.forEach(groupColumns, function (col) {
				var val = row.Items[col.fieldIndex].FormattedValue;
				keyParts.push(val);
				var label = ko.unwrap(col.fieldLabel) || col.fieldName;
				var esc = function (v) { return $('<div>').text(v == null ? '' : v).html(); };
				displayParts.push(!col.showLabel || col.showLabel() ? '<b>' + esc(label) + '</b> - ' + esc(val) : esc(val));
			});

			var key = keyParts.join('|');

			if (!groups[key]) {
				groups[key] = {
					display: displayParts.join('<br>'),
					rows: []
				};
			}

			groups[key].rows.push(row);
		});

		return _.values(groups);
	});

	self.OuterGroupData.subscribe(function (x) {
		_.forEach(x, function (g, i) { g.groupIndex = i; });
		self.outerGroupData(x);
	});

	self.useStoredProc = ko.observable(false);
	self.StoredProcId = ko.observable();
	self.Parameters = ko.observableArray([]);
	self.showParameters = ko.observable(true);
	self.isPrintPage = function () { return options.printPage === true || self.ReportMode() === 'print'; };
	self.pager = new pagerViewModel();
	self.currentSql = ko.observable();
	self.currentConnectKey = ko.observable();
	self.adminMode = ko.observable(false);
	// Permissions granted without Admin Mode (Users & Access page). They only show the matching options;
	// the server checks every one of them again, limited to the user's own Client Id.
	self.permissions = ko.observableArray((options.userSettings && options.userSettings.permissions) || []);
	self.hasPermission = function (key) { return self.permissions().indexOf(key) >= 0; };
	self.canManageAccess = ko.pureComputed(function () { return self.adminMode() || self.hasPermission('ManageAccess'); });
	self.canManageHeaderFooter = ko.pureComputed(function () { return self.adminMode() || self.hasPermission('ManageHeaderFooter'); });
	self.canViewSql = ko.pureComputed(function () { return self.adminMode() || self.hasPermission('ViewSql'); });
	self.allExpanded = ko.observable(false);
	self.pager.currentPage(1);

	// Reactive substituted header/footer html for on-screen rendering.
	// Re-evaluates when the source html, current page, or total pages change.
	self.displayHeaderHtml = ko.computed(function () {
		var html = self.headerDesigner ? self.headerDesigner.headerHtml() : '';
		self.pager.currentPage(); self.pager.pages();
		return self.substituteReportPlaceholders(html);
	});
	self.displayFooterHtml = ko.computed(function () {
		var html = self.footerDesigner ? self.footerDesigner.footerHtml() : '';
		self.pager.currentPage(); self.pager.pages();
		return self.substituteReportPlaceholders(html);
	});

	self.x = ko.observable(0);
	self.y = ko.observable(0);
	self.width = ko.observable(3);
	self.height = ko.observable(2);
	var tokenKey = 'token-key';
	var token = JSON.parse(localStorage.getItem(tokenKey));

	self.usingAi = ko.observable(true);
	self.queryPrompt = "";
	self.textQuery = new textQuery(options);
	self.ReportMode.subscribe(function (mode) {
		if (mode == 'start' || mode == 'generate') setTimeout(self.textQuery.setupSearch, 0);
	});

	self.aiChatVisible = ko.observable(false);
	self.aiAutocompleteDisabled = ko.observable(false);
	self.aiMessages = ko.observableArray([]);
	self.aiHistory = []; 
	self.aiAutocompleteDisabled.subscribe(function (newValue) {
		self.textQuery.disabled = newValue;
	});

	self.toggleAiChat = function () {
		self.aiChatVisible(!self.aiChatVisible());
		const popup = document.getElementById("aiPopup");
		popup.classList.toggle("d-none", !self.aiChatVisible());

		if (self.aiChatVisible()) {
			setTimeout(function () {
				self.textQuery.setupQuery();
			}, 250);
		}
	};

	self.clearAiChat = function (skipResetQuery) {
		self.aiMessages([]);
		self.aiHistory = [];
		if (skipResetQuery !== true) {
			self.textQuery.resetQuery();
		}
	};

	self.sendAiMessage = function () {
		var queryInput = document.getElementById("query-input");
		if (!queryInput) return;

		var msg = queryInput.innerText.trim();
		if (!msg) return;

		self.aiMessages.push({ role: "user", content: msg });
		self.aiHistory.push({ role: "user", content: msg });
		queryInput.innerText = "";
		self.aiMessages.push({ role: "assistant", content: "..." });
		self.processAiMessage(msg);
	};

	self.processAiMessage = function(msg) {
		self.SaveReport(false);
		self.aiMessages.pop();
		self.aiMessages.push({ role: "assistant", content: "..." });
		var fieldIds = _.filter(self.textQuery.queryItems, { type: 'Field' }).map(function (x) { return x.value });
		self.textQuery.resetQuery();

		var reportJson = self.BuildReportData();
		fieldIds = _.uniq(reportJson.SelectedFieldIDs.concat(fieldIds.map(Number)));

		ajaxcall({
			type: 'POST',
			url: options.runReportApiUrl,
			data: JSON.stringify({
				method: "/ReportApi/RunQueryAiAlt",
				query: msg,
				fieldIds: fieldIds.join(","),
				reportJson: JSON.stringify(reportJson)
			}),
			noBlocking: true
		}).done(function (result) {
			if (result.d) result = result.d;
			if (result.success === false) {
				self.aiMessages.pop();
				self.aiMessages.push({ role: "assistant", content: result.message || "⚠️ Could not process this correctly, please try again." });
				return;
			}

			options.reportSql = result.reportSql;
			options.reportConnect = result.connectKey;
			self.PrepFields(result.report);
			self.PopulateReport(result.report);

			self.aiMessages.pop();
			var msg = result.aiMessage || "Report updated.";
			self.aiMessages.push({ role: "assistant", content: msg });
			self.aiHistory.push({ role: "assistant", content: msg });
		});
	};

	self.aiMessages.subscribe(function () {
		const el = document.getElementById("aiChatBody");
		if (el) el.scrollTop = el.scrollHeight;
	});

	self.appSettings = {
		useClientIdInAdmin: false,
		useSqlBuilderInAdminMode: false,
		useSqlCustomField: ko.observable(true),
		noFolders: false,
		noDefaultFolder: false,
		showEmptyFolders: false,
		useAltPdf: ko.observable(false),
		altPdfRowLimit: 100,
		exportRowLimit: 0,
		exportRowLimitMode: 'warn',
		useAltPivot: false,
		dontXmlExport: false,
		dontWordExport: false,
		usePromptBuilder: ko.observable(true),
		showPageSize: false,
		showImportExport: ko.observable(false),
		useFunctions: ko.observable(false),
		canCopyReport: ko.observable(true),
		showScheduling: ko.observable(false),
		showDesignerHints: ko.observable(true),
		defaultDateFormat: 'United States',
		aiProvider: ko.observable(''),
		aiEnabled: ko.observable(false)
	};
	self.appSettings = options && options.appSettings ? options.appSettings : self.appSettings;

	// ── Hints Toggle ──
	self.showHints = ko.observable(false);
	self.showHints.subscribe(function (on) {
		setTimeout(function () {
			var tooltipEls = document.querySelectorAll('.hint-tip[data-bs-toggle="tooltip"]');
			tooltipEls.forEach(function (el) {
				if (!bootstrap.Tooltip.getInstance(el)) {
					new bootstrap.Tooltip(el, { trigger: 'hover focus', html: true });
				}
			});
			if (on) self.initAggregateHelpTips();
		}, 100);
	});

	self.initAggregateHelpTips = function () {
		document.querySelectorAll('.aggregate-help-tip').forEach(function (el) {
			var existing = bootstrap.Tooltip.getInstance(el);
			if (existing) existing.dispose();
			var html = el.getAttribute('data-agg-tooltip');
			if (html) {
				new bootstrap.Tooltip(el, { title: html, html: true, sanitize: false, placement: 'left', trigger: 'hover focus', container: 'body' });
			}
		});
	};

	// ── Aggregate Help Tooltips ──
	var _aggDescriptions = {
		'Group': { icon: 'fa-object-group', desc: 'Group rows by this field — used as label/category' },
		'Count': { icon: 'fa-hashtag', desc: 'Count rows per group' },
		'Sum': { icon: 'fa-plus', desc: 'Total of all values per group' },
		'Average': { icon: 'fa-balance-scale', desc: 'Average value per group' },
		'Min': { icon: 'fa-arrow-down', desc: 'Smallest value per group' },
		'Max': { icon: 'fa-arrow-up', desc: 'Largest value per group' },
		'Pivot': { icon: 'fa-random', desc: 'Turn values into column headers (cross-tab)' },
		'Only in Detail': { icon: 'fa-eye-slash', desc: 'Only show when drilling down into detail' },
		'Group in Detail': { icon: 'fa-indent', desc: 'Group rows in the drilldown detail view' },
		'Csv': { icon: 'fa-list', desc: 'Comma-separated list of values per group' }
	};

	self.getAggregateTooltip = function (field) {
		var opts = field.fieldAggregate || [];
		if (!opts.length) return '';
		var lines = [];
		_.forEach(opts, function (opt) {
			var info = _aggDescriptions[opt];
			if (info) {
				lines.push('<div><i class="fa ' + info.icon + '" style="width:16px;text-align:center;"></i> <b>' + opt + '</b> — ' + info.desc + '</div>');
			}
		});
		return '<div style="max-width:260px;text-align:left;font-size:11px;line-height:1.6;">' + lines.join('') + '</div>';
	};

	// ── AI Assistant (Action-Driven Architecture)
	self.aiAssistantEnabled = ko.observable(false);
	self.aiAssistantMessages = ko.observableArray([]);
	self.aiAssistantLoading = ko.observable(false);
	self.aiAssistantInput = ko.observable('');
	self.aiConversationHistory = [];
	self.aiReportApplied = ko.observable(false);

	// the selected table, or else the one with the most to show: a number, a category and a date
	self.aiFocusTable = ko.pureComputed(function () {
		var focus = self.SelectedTable();
		if (focus) return aiTableShape(focus, self.ChooseFields().length ? self.ChooseFields() : null);
		return aiBestTable(self.Tables());
	});
	self.aiExampleTable = ko.pureComputed(function () {
		return (self.aiFocusTable() && self.aiFocusTable().table) || 'Orders';
	});
	self.aiQuickPrompts = ko.pureComputed(function () {
		var shape = self.aiFocusTable();
		if (!shape || !shape.table) {
			return [
				{ icon: 'fa-bar-chart', label: 'Summary report', prompt: 'Build a summary report with a bar chart' },
				{ icon: 'fa-line-chart', label: 'Trend analysis', prompt: 'Show me a trend line chart of data over time' },
				{ icon: 'fa-tachometer', label: 'KPI widget', prompt: 'Create a KPI dashboard widget showing a key metric' }
			];
		}
		var t = shape.table, prompts = [];
		if (shape.number && shape.category) prompts.push({ icon: 'fa-bar-chart', label: shape.number + ' by ' + shape.category, prompt: 'Show total ' + shape.number + ' by ' + shape.category + ' from the ' + t + ' table as a bar chart' });
		if (shape.number && shape.date) prompts.push({ icon: 'fa-line-chart', label: shape.number + ' over time', prompt: 'Show total ' + shape.number + ' by month using ' + shape.date + ' from the ' + t + ' table as a line chart' });
		if (shape.number && shape.category) prompts.push({ icon: 'fa-list-ol', label: 'Top 10 ' + shape.category, prompt: 'Show the top 10 ' + shape.category + ' by total ' + shape.number + ' from the ' + t + ' table' });
		if (shape.number) prompts.push({ icon: 'fa-tachometer', label: 'Total ' + shape.number, prompt: 'Create a KPI showing total ' + shape.number + ' from the ' + t + ' table' });
		if (!shape.number && shape.category) prompts.push({ icon: 'fa-pie-chart', label: t + ' by ' + shape.category, prompt: 'Show the count of ' + t + ' by ' + shape.category + ' as a pie chart' });
		if (!shape.number && shape.date) prompts.push({ icon: 'fa-line-chart', label: t + ' over time', prompt: 'Show the count of ' + t + ' by month using ' + shape.date + ' as a line chart' });
		prompts.push({ icon: 'fa-table', label: 'List of ' + t, prompt: 'Build a list report of the ' + t + ' table' });
		return prompts.slice(0, 4);
	});
	self.aiFollowUpPrompts = ko.pureComputed(function () {
		var shape = aiTableShape({}, self.SelectedFields());
		var prompts = [];
		if (shape.date) {
			prompts.push({ label: '+ Filter this year', prompt: 'Add a filter for this year on ' + shape.date });
			prompts.push({ label: 'By month', prompt: 'Break it down by month using ' + shape.date });
		}
		if (shape.number && shape.category) prompts.push({ label: 'Top 10', prompt: 'Show only the top 10 ' + shape.category + ' by ' + shape.number });
		prompts.push(self.ReportType() === 'List'
			? { label: 'As a bar chart', prompt: 'Change to a bar chart' }
			: { label: 'Change chart type', prompt: 'Change to a different chart type that fits this data better' });
		return prompts;
	});
	self.runAiPrompt = function (p) {
		self.aiAssistantInput(p.prompt);
		self.sendAiAssistantMessage();
	};

	self.hasAiConfigured = ko.computed(function () {
		if (self.appSettings.aiEnabled) {
			var enabled = ko.isObservable(self.appSettings.aiEnabled) ? self.appSettings.aiEnabled() : self.appSettings.aiEnabled;
			if (enabled) return true;
		}
		if (!self.appSettings.aiProvider) return false;
		var provider = ko.isObservable(self.appSettings.aiProvider) ? self.appSettings.aiProvider() : self.appSettings.aiProvider;
		return provider && provider !== '' && provider !== 'none';
	});

	// ── Build lightweight current report state for AI context ──
	self.buildCurrentReportContext = function () {
		var fields = self.SelectedFields();
		if (!fields || fields.length === 0) return null;

		var fieldList = [];
		_.forEach(fields, function (f) {
			var entry = {
				table: f.tableName || '',
				field: f.fieldName || '',
				aggregate: f.selectedAggregate ? ko.unwrap(f.selectedAggregate) : 'None',
				groupInGraph: f.groupInGraph ? ko.unwrap(f.groupInGraph) : false
			};
			// Include formatting info so AI knows what's already set
			var fmt = f.fieldFormat ? ko.unwrap(f.fieldFormat) : '';
			if (fmt && fmt !== 'Auto') entry.fieldFormat = fmt;
			var fc = f.fontColor ? ko.unwrap(f.fontColor) : '';
			if (fc) entry.fontColor = fc;
			var bc = f.backColor ? ko.unwrap(f.backColor) : '';
			if (bc) entry.backColor = bc;
			// Flag custom SQL fields
			if (f.isFormulaField === true && f.formulaType === 'sql') {
				entry.isCustomSqlField = true;
			}
			var label = f.fieldLabel ? ko.unwrap(f.fieldLabel) : '';
			if (label) entry.label = label;
			if (f.disabled && ko.unwrap(f.disabled)) entry.hidden = true;
			if (f.hideInDetail && ko.unwrap(f.hideInDetail)) entry.hideInDetail = true;
			if (f.dontSubTotal && ko.unwrap(f.dontSubTotal)) entry.dontSubTotal = true;
			if (f.filterOnFly && ko.unwrap(f.filterOnFly)) entry.filterOnFly = true;
			if (f.matrixRole && ko.unwrap(f.matrixRole)) entry.matrixRole = ko.unwrap(f.matrixRole);
			fieldList.push(entry);
		});

		// Collect current filters
		var filterList = [];
		var filterGroups = self.FilterGroups();
		if (filterGroups && filterGroups.length > 0) {
			var fg = filterGroups[0];
			if (fg && fg.Filters) {
				_.forEach(ko.unwrap(fg.Filters), function (filter) {
					var field = ko.unwrap(filter.Field);
					if (field) {
						filterList.push({
							table: field.tableName || '',
							field: field.fieldName || '',
							operator: ko.unwrap(filter.Operator) || '=',
							value: ko.unwrap(filter.Value) || '',
							value2: ko.unwrap(filter.Value2) || ''
						});
					}
				});
			}
		}

		var sortList = [];
		var sortField = _.find(fields, function (f) { return f.fieldId === self.SortByField(); });
		if (sortField) sortList.push({ table: sortField.tableName, field: sortField.fieldName, descending: !!self.SortDesc() });
		_.forEach(self.SortFields(), function (s) {
			var sf = _.find(fields, function (f) { return f.fieldId === s.sortByFieldId(); });
			if (sf) sortList.push({ table: sf.tableName, field: sf.fieldName, descending: !!s.sortDesc() });
		});

		return {
			reportName: self.ReportName() || '',
			reportType: self.ReportType() || 'List',
			fields: fieldList,
			filters: filterList,
			sortBy: sortList,
			settings: {
				includeSubTotals: !!self.IncludeSubTotal(),
				showUniqueRecords: !!self.ShowUniqueRecords(),
				onlyTop: self.OnlyTop ? self.OnlyTop() : null
			}
		};
	};

	// ── Send AI message ──
	self.sendAiAssistantMessage = function () {
		var msg = self.aiAssistantInput().trim();
		if (!msg) return;

		self.aiAssistantMessages.push({ role: 'user', content: msg });
		self.aiAssistantInput('');
		self.aiAssistantLoading(true);

		var currentContext = self.buildCurrentReportContext();
		self.aiConversationHistory.push({ role: 'user', content: msg });

		ajaxcall({
			url: options.apiUrl.replace('CallReportApi', 'CallPostReportApi'),
			type: 'POST',
			data: JSON.stringify({
				method: "/ReportApi/RunAiReportAssistant",
				model: JSON.stringify({
					userMessage: msg,
					conversationHistory: JSON.stringify(self.aiConversationHistory),
					currentReportJson: currentContext ? JSON.stringify(currentContext) : null
				})
			}),
			noBlocking: true
		}).done(function (result) {
			if (result.d) result = result.d;
			if (result.result) result = result.result;

			if (result && result.success === false) {
				self.aiAssistantMessages.push({ role: 'assistant', content: result.message || 'Error processing request.' });
				self.aiConversationHistory.push({ role: 'assistant', content: result.message || 'Error' });
				self.aiAssistantLoading(false);
				return;
			}

			var aiMessage = result.message || 'Done.';
			self.aiAssistantMessages.push({ role: 'assistant', content: aiMessage });
			self.aiConversationHistory.push({ role: 'assistant', content: aiMessage });

			// If AI returned actions, apply them to the designer via UI functions
			if (result.actions) {
				var actions = result.actions;
				// Handle case where actions comes as a string (parse it)
				if (typeof actions === 'string') {
					try { actions = JSON.parse(actions); } catch (e) { console.error('AI: could not parse actions string:', e); }
				}
				self.applyAiActions(actions);
			}

			self.aiAssistantLoading(false);
		}).fail(function (xhr) {
			var errMsg = 'AI request failed';
			try {
				var resp = typeof xhr.responseJSON === 'object' ? xhr.responseJSON : JSON.parse(xhr.responseText);
				if (resp && resp.message) errMsg = resp.message;
			} catch (e) { }
			self.aiAssistantMessages.push({ role: 'assistant', content: 'Error: ' + errMsg });
			self.aiConversationHistory.push({ role: 'assistant', content: 'Error: ' + errMsg });
			self.aiAssistantLoading(false);
		});
	};

	// ── Apply AI actions by driving existing UI functions ──
	// Fields go through loadTableFields → setupField — the exact same path as manual use.
	self.applyAiActions = function (actions, runOpts) {
		var applied = $.Deferred();
		try {

			// Set report name/description
			if (actions.reportName) self.ReportName(actions.reportName);
			if (actions.reportDescription) self.ReportDescription(actions.reportDescription);

			// Determine if we should clear existing fields
			var shouldClear = actions.clearExisting !== false; // default true
			var hasNewFields = actions.fields && actions.fields.length > 0;

			if (shouldClear && hasNewFields) {
				self.SelectedFields([]);
				// Clear filters too when building fresh
				if (self.FilterGroups() && self.FilterGroups().length > 0) {
					self.FilterGroups()[0].Filters([]);
				}
			}

			// A filter needs its field on the report, so filter-only fields are added as hidden columns
			var aiNorm = function (s) { return (s || '').toLowerCase().replace(/[\s_]/g, ''); };
			var aiHasField = function (table, field) {
				var inActions = _.some(actions.fields || [], function (f) { return aiNorm(f.field) === aiNorm(field) && (!table || !f.table || aiNorm(f.table) === aiNorm(table)); });
				var inReport = _.some(self.SelectedFields(), function (sf) { return aiNorm(sf.fieldName) === aiNorm(field) && (!table || aiNorm(sf.tableName) === aiNorm(table)); });
				return inActions || inReport;
			};
			var aiType = actions.reportType || self.ReportType();
			var aiGrouped = ['List', 'Treemap'].indexOf(aiType) < 0 && _.some((actions.fields || []).concat(_.map(self.SelectedFields(), function (sf) { return { aggregate: sf.selectedAggregate() }; })), function (f) {
				return f.aggregate && ['None', 'Only in Detail', 'Group in Detail', 'Do Not Display'].indexOf(f.aggregate) < 0;
			});
			_.forEach(actions.filters || [], function (flt) {
				if (!flt || !flt.field || flt.remove || aiHasField(flt.table, flt.field)) return;
				actions.fields = (actions.fields || []).concat([{ table: flt.table, field: flt.field, aggregate: aiGrouped ? 'Max' : 'None', hidden: true, filterOnly: true }]);
			});
			hasNewFields = actions.fields && actions.fields.length > 0;

			// ── Load fields from tables using existing UI functions ──
			if (hasNewFields) {
				// Group requested fields by table
				var fieldsByTable = {};
				_.forEach(actions.fields, function (f) {
					var tbl = (f.table || '').toLowerCase();
					if (!fieldsByTable[tbl]) fieldsByTable[tbl] = [];
					fieldsByTable[tbl].push(f);
				});

				var tableNames = Object.keys(fieldsByTable);
				var tableIndex = 0;

				// Log available tables for debugging

				// Process tables sequentially (each loadTableFields is async)
				var processNextTable = function () {
					if (tableIndex >= tableNames.length) {
						// All tables processed — now apply report type, filters, settings, and run
						self._applyAiPostFields(actions, runOpts, applied);
						return;
					}

					var tblKey = tableNames[tableIndex];
					var requestedFields = fieldsByTable[tblKey];
					tableIndex++;

					// Find the table in available Tables — flexible matching
					var table = _.find(self.Tables(), function (t) {
						var tn = (t.tableName || '').toLowerCase();
						var td = (t.displayName || '').toLowerCase();
						var key = tblKey.toLowerCase();
						return tn === key || td === key
							|| tn.replace(/[\s_]/g, '') === key.replace(/[\s_]/g, '')
							|| td.replace(/[\s_]/g, '') === key.replace(/[\s_]/g, '');
					});

					if (!table) {
						console.warn('AI: table not found:', tblKey, '— available:', _.map(self.Tables(), 'tableName').join(', '));
						processNextTable();
						return;
					}


					// Load fields for this table (same as user clicking a table in the UI)
					var loadPromise = self.loadTableFields(table);
					if (loadPromise && loadPromise.done) {
						loadPromise.done(function () {

							// Fields are now in self.ChooseFields() — find and select the ones AI wants
							_.forEach(requestedFields, function (rf) {
								var rfName = (rf.field || '').toLowerCase().replace(/[\s_]/g, '');
								var chosenField = _.find(self.ChooseFields(), function (cf) {
									var cfName = (cf.fieldName || '').toLowerCase().replace(/[\s_]/g, '');
									var cfDbName = (cf.fieldDbName || '').toLowerCase().replace(/[\s_]/g, '');
									return cfName === rfName || cfDbName === rfName;
								});

								if (chosenField) {

									// Check if already selected
									var alreadySelected = _.find(self.SelectedFields(), function (sf) {
										return sf.fieldId === chosenField.fieldId && sf.tableName === chosenField.tableName;
									});
									if (!alreadySelected) {
										self.SelectedFields.push(chosenField);
									} else {
										chosenField = alreadySelected; // Use existing reference for aggregate/label setting
									}

									// Set aggregate if specified — always apply (even if field already existed, AI may be changing it)
									if (rf.aggregate && chosenField.selectedAggregate) {
										// Validate the aggregate is in the field's allowed options
										var allowedAggs = (chosenField.fieldAggregate || []).concat(chosenField.fieldAggregateWithDrilldown || []);
										var aggToSet = rf.aggregate;
										if (rf.filterOnly && aggToSet !== 'None') {
											aggToSet = _.find(['Max', 'Min', 'Count'], function (a) { return allowedAggs.indexOf(a) >= 0; }) || 'None';
										}
										if (aggToSet !== 'None' && allowedAggs.length > 0 && allowedAggs.indexOf(aggToSet) < 0) {
											// Try case-insensitive match
											var matched = _.find(allowedAggs, function (a) { return a.toLowerCase() === aggToSet.toLowerCase(); });
											if (matched) aggToSet = matched;
											else console.warn('AI: aggregate "' + aggToSet + '" not in allowed options:', allowedAggs.join(', '));
										}
										chosenField.selectedAggregate(aggToSet);
									}

									// Set groupInGraph
									if (rf.groupInGraph && chosenField.groupInGraph) {
										chosenField.groupInGraph(true);
									}

									// Column options the AI can set
									if (typeof rf.hidden === 'boolean' && chosenField.disabled) chosenField.disabled(rf.hidden);
									if (typeof rf.hideInDetail === 'boolean' && chosenField.hideInDetail) chosenField.hideInDetail(rf.hideInDetail);
									if (typeof rf.dontSubTotal === 'boolean' && chosenField.dontSubTotal) chosenField.dontSubTotal(rf.dontSubTotal);
									if (typeof rf.filterOnFly === 'boolean' && chosenField.filterOnFly) chosenField.filterOnFly(rf.filterOnFly);
									if (rf.totalRowAggregate && chosenField.totalRowAggregate) chosenField.totalRowAggregate(rf.totalRowAggregate);
									if (typeof rf.matrixRole === 'string' && chosenField.matrixRole) chosenField.matrixRole(rf.matrixRole === 'none' ? '' : rf.matrixRole);

									// Set custom label
									if (rf.label && chosenField.fieldLabel) {
										chosenField.fieldLabel(rf.label);
									}

									// Set field formatting (only if AI provided these)
									if (rf.fieldFormat && chosenField.fieldFormat) chosenField.fieldFormat(rf.fieldFormat);
									if (rf.currencyFormat && chosenField.currencyFormat) chosenField.currencyFormat(rf.currencyFormat);
									if (rf.decimalPlaces != null && chosenField.decimalPlaces) chosenField.decimalPlaces(rf.decimalPlaces);
									if (rf.fontColor && chosenField.fontColor) chosenField.fontColor(rf.fontColor);
									if (rf.backColor && chosenField.backColor) chosenField.backColor(rf.backColor);
									if (rf.headerFontColor && chosenField.headerFontColor) chosenField.headerFontColor(rf.headerFontColor);
									if (rf.headerBackColor && chosenField.headerBackColor) chosenField.headerBackColor(rf.headerBackColor);
									if (rf.fontBold === true && chosenField.fontBold) chosenField.fontBold(true);
									if (rf.headerFontBold === true && chosenField.headerFontBold) chosenField.headerFontBold(true);
									if (rf.fieldAlign && chosenField.fieldAlign) chosenField.fieldAlign(rf.fieldAlign);
								} else {
									console.warn('AI: field not found:', rf.field, '(normalized:', rfName, ') — available:', _.map(self.ChooseFields(), function (cf) { return cf.fieldName; }).join(', '));
								}
							});

							processNextTable();
						}).fail(function () {
							console.warn('AI: failed to load fields for table:', tblKey);
							processNextTable();
						});
					} else {
						console.warn('AI: loadTableFields returned no promise for:', tblKey);
						processNextTable();
					}
				};

				processNextTable();
			} else {
				// No new fields — just apply type/filters/settings changes
				self._applyAiPostFields(actions, runOpts, applied);
			}

		} catch (e) {
			console.error('Error applying AI actions:', e);
			self.aiAssistantMessages.push({
				role: 'assistant',
				content: 'Had trouble applying the changes to the designer. Error: ' + e.message
			});
			applied.reject(e);
		}
		return applied.promise();
	};

	// ── Apply report type, filters, settings after fields are loaded ──
	self._applyAiPostFields = function (actions, runOpts, applied) {
		try {
			// Set report type (matched to a known type, ignoring case)
			if (actions.reportType) {
				var knownType = _.find(_.uniq(self.chartTypes.concat(_.map(self.moreChartTypes || [], 'id'))), function (t) { return t.toLowerCase() === String(actions.reportType).trim().toLowerCase(); });
				if (knownType) { actions.reportType = knownType; self.ReportType(knownType); }
				else console.warn('AI: unknown report type', actions.reportType);
			}

			// Apply HTML template for Html report type
			if (actions.htmlTemplate && actions.reportType === 'Html') {
				// Delay to let KO render the Summernote editor after ReportType changes to 'Html'
				var htmlContent = actions.htmlTemplate;
				setTimeout(function () {
					self.reportHtml(htmlContent);
					// Also push directly into Summernote editor in case the binding update doesn't catch it
					if (self.reportHtml.editor) {
						self.reportHtml.editor.summernote('code', htmlContent);
					}
				}, 500);
			}

			// Apply filters
			if (actions.filters && actions.filters.length > 0 && self.FilterGroups().length > 0) {
				var fg = self.FilterGroups()[0];
				_.forEach(actions.filters, function (f) {
					// Find the matching field in SelectedFields
					var fName = (f.field || '').toLowerCase().replace(/\s/g, '');
					var tName = (f.table || '').toLowerCase().replace(/\s/g, '');
					var matchedField = _.find(self.SelectedFields(), function (sf) {
						var sfName = (sf.fieldName || '').toLowerCase().replace(/\s/g, '');
						var sfTable = (sf.tableName || '').toLowerCase().replace(/\s/g, '');
						return sfName === fName && (!tName || sfTable === tName);
					});

					if (matchedField) {
						var existing = _.filter(fg.Filters(), function (x) { var xf = ko.unwrap(x.Field); return xf && xf.fieldId === matchedField.fieldId; });
						_.forEach(existing, function (x) { fg.Filters.remove(x); });
						if (f.remove === true) return;
						fg.AddFilter({
							FieldId: matchedField.fieldId,
							Operator: f.operator || '=',
							Value1: f.value || '',
							Value2: f.value2 || '',
							AndOr: 'AND'
						});
					} else {
						console.warn('AI: filter field not found:', f.field);
						self.aiAssistantMessages.push({ role: 'assistant', content: "I couldn't find the field \"" + (f.table ? f.table + ' > ' : '') + f.field + "\" for that filter, so the filter wasn't added. Check the field name and try again." });
					}
				});
			}

			// Apply chart settings
			if (actions.settings) {
				var s = actions.settings;
				if (s.barChartHorizontal && self.barChartHorizontal) self.barChartHorizontal(true);
				if (s.barChartStacked && self.barChartStacked) self.barChartStacked(true);
				if (s.pieChartDonut && self.pieChartDonut) self.pieChartDonut(true);
				if (s.lineChartArea && self.lineChartArea) self.lineChartArea(true);
				if (s.showDataWithGraph && self.ShowDataWithGraph) self.ShowDataWithGraph(true);
				if (s.onlyTop && self.OnlyTop) self.OnlyTop(s.onlyTop);

				// Apply chart colors/appearance
				if (self.chartOptions) {
					var opts = self.chartOptions();
					var updated = false;
					if (s.seriesColors && s.seriesColors.length > 0) {
						opts = Object.assign({}, opts, { seriesColors: s.seriesColors });
						updated = true;
					}
					if (s.backgroundColor) {
						opts = Object.assign({}, opts, { backgroundColor: s.backgroundColor });
						updated = true;
					}
					if (s.fontColor) {
						opts = Object.assign({}, opts, { fontColor: s.fontColor });
						updated = true;
					}
					if (s.fontSize) {
						opts = Object.assign({}, opts, { fontSize: s.fontSize });
						updated = true;
					}
					if (updated) {
						self.chartOptions(opts);
					}
				}
			}

			// Apply custom SQL fields
			if (actions.customFields && actions.customFields.length > 0 && !self.hasAdvancedCustomFields()) {
				toastr.error('You do not have permission to create advanced Custom Fields');
			}
			else if (actions.customFields && actions.customFields.length > 0) {
				_.forEach(actions.customFields, function (cf) {
					try {

						// Set up the formula state
						self.formulaFieldLabel(cf.label || 'Custom');
						self.formulaDataFormat(cf.dataFormat || 'String');
						self.formulaType('sql');

						// Configure the customSqlField model
						var sqlField = self.customSqlField;
						sqlField.clear();
						sqlField.selectedSqlFunction(cf.sqlFunction || 'Other');

						// Set field reference if provided
						if (cf.fieldRef) {
							var parts = cf.fieldRef.split('>');
							sqlField.selectedField(parts.length > 1 ? parts[0].trim() + ' > ' + parts[1].trim() : parts[0].trim());
							// Find the table ID for the field
							if (parts.length > 1) {
								var tblName = parts[0].trim().toLowerCase().replace(/[\s_]/g, '');
								var matchedTable = _.find(self.Tables(), function (t) {
									return (t.tableName || '').toLowerCase().replace(/[\s_]/g, '') === tblName
										|| (t.displayName || '').toLowerCase().replace(/[\s_]/g, '') === tblName;
								});
								if (matchedTable) sqlField.selectedFieldTableId(matchedTable.tableId);
							}
						}

						// Set input value for functions that need it (LEFT, RIGHT, SUBSTRING)
						if (cf.inputValue) sqlField.inputValue(cf.inputValue);

						// Set conditions for conditional functions
						if (cf.conditions && cf.conditions.length > 0) {
							sqlField.conditions(cf.conditions.map(sqlField.newCondition));
						}

						// Set else case
						if (cf.elseCase) {
							sqlField.elseCase(cf.elseCase);
						}

						// For "Other" (raw SQL), set the custom SQL directly
						if (cf.sqlFunction === 'Other' && cf.customSQL) {
							sqlField.customSQL(cf.customSQL);
							sqlField.fieldSql(cf.customSQL);
							sqlField.expression(cf.customSQL);
						}

						// Generate the SQL and create the field
						var generatedSql = sqlField.generateSQL();

						// Create the field using existing formula field infrastructure
						var field = self.getEmptyFormulaField();
						field.fieldName = cf.label || 'Custom';
						field.fieldFormat = cf.dataFormat || 'String';
						field.formulaType = 'sql';
						field.customSqlField = sqlField.toJSON();
						field.fieldSettings = {
							formulaType: 'sql',
							customSqlField: sqlField.toJSON()
						};

						var setupField = self.setupField(field);

						// Set aggregate if specified
						if (cf.aggregate && cf.aggregate !== 'None' && setupField.selectedAggregate) {
							setupField.selectedAggregate(cf.aggregate);
						}

						self.SelectedFields.push(setupField);

					} catch (cfError) {
						console.error('AI: error creating custom field:', cf.label, cfError);
					}
				});

				// Clean up formula state
				self.clearFormulaField();
			}

			// Detect aggregate report
			var hasAggregate = _.some(self.SelectedFields(), function (f) {
				var agg = f.selectedAggregate ? ko.unwrap(f.selectedAggregate) : '';
				var hidden = f.disabled ? ko.unwrap(f.disabled) : false;
				return !hidden && agg && agg !== 'None' && agg !== '' && agg !== 'Only in Detail' && agg !== 'Group in Detail' && agg !== 'Do Not Display';
			});
			var aiSettings = actions.settings || {};
			// grouped or aggregated fields don't work as a List
			if (hasAggregate && self.ReportType() === 'List') self.ReportType('Summary');
			if (hasAggregate && self.IsAggregateReport) {
				self.IsAggregateReport(true);
				if (self.IncludeSubTotal) self.IncludeSubTotal(aiSettings.includeSubTotals !== false);
			}
			if (typeof aiSettings.showUniqueRecords === 'boolean' && self.ShowUniqueRecords) self.ShowUniqueRecords(aiSettings.showUniqueRecords);

			// Sorting
			if (actions.sortBy && actions.sortBy.length) {
				var sortFields = _.compact(_.map(actions.sortBy, function (s) {
					var sf = _.find(self.SelectedFields(), function (x) {
						return (x.fieldName || '').toLowerCase().replace(/[\s_]/g, '') === (s.field || '').toLowerCase().replace(/[\s_]/g, '')
							&& (!s.table || (x.tableName || '').toLowerCase().replace(/[\s_]/g, '') === (s.table || '').toLowerCase().replace(/[\s_]/g, ''));
					});
					return sf ? { id: sf.fieldId, desc: s.descending === true } : null;
				}));
				if (sortFields.length) {
					self.SortByField(sortFields[0].id);
					self.SortDesc(sortFields[0].desc);
					self.SortFields([]);
					_.forEach(sortFields.slice(1), function (s) { self.addSortField(s.id, s.desc); });
				}
			}

			self.aiReportApplied(true);
			// without Live Preview, running would save and close the designer; just configure
			if ((runOpts && runOpts.noRun) || !self.activeDesign()) {
				if (!(runOpts && runOpts.noRun)) toastr.success('AI has updated your report');
				if (applied) applied.resolve();
				return;
			}

			// Auto-run the report so user sees results immediately
			// For Html reports, delay to let the template get applied first
			if (self.SelectedFields().length > 0) {
				var isHtmlReport = (actions.reportType === 'Html' && actions.htmlTemplate);
				if (isHtmlReport) {
					setTimeout(function () { self.RunReport(false, true); }, 800);
				} else {
					self.RunReport(false, true);
				}
			}

			toastr.success('AI has updated your report');
			if (applied) applied.resolve();

		} catch (e) {
			console.error('Error in _applyAiPostFields:', e);
			if (applied) applied.reject(e);
		}
	};

	// ── Quick action: Ask AI to recommend a chart based on current fields ──
	self.getAiRecommendation = function () {
		if (!self.hasAiConfigured()) return;
		self.aiAssistantInput('Based on my current data fields, recommend the best visualization type and configure it for me.');
		self.sendAiAssistantMessage();
	};

	// ── Clear AI conversation ──
	self.clearAiAssistant = function () {
		self.aiAssistantMessages([]);
		self.aiConversationHistory = [];
		self.aiReportApplied(false);
	};

	// Auto-scroll AI chat to bottom on new messages
	self.aiAssistantMessages.subscribe(function () {
		setTimeout(function () {
			var el = document.querySelector('.ai-assist-messages');
			if (el) el.scrollTop = el.scrollHeight;
		}, 50);
	});

	// ── Smart Suggestions (rule-based, no AI) ──
	self.smartSuggestion = ko.observable('');
	self.suggestedType = ko.observable('');

	self.computeSmartSuggestion = ko.computed(function () {
		var fields = self.SelectedFields();
		if (!fields || fields.length < 2) { self.smartSuggestion(''); self.suggestedType(''); return; }

		var hasDate = false, numericCount = 0, categoricalCount = 0;
		_.forEach(fields, function (f) {
			var type = (f.fieldType || '').toLowerCase();
			var fmt = f.fieldFormat ? (ko.isObservable(f.fieldFormat) ? f.fieldFormat() : f.fieldFormat) : '';
			if (type === 'date' || type === 'datetime' || fmt === 'Date' || fmt === 'Date and Time') hasDate = true;
			else if (type === 'int' || type === 'decimal' || type === 'money' || type === 'float' || type === 'double' || type === 'bigint' ||
				fmt === 'Currency' || fmt === 'Percentage' || fmt === 'Decimal' || fmt === 'Number') numericCount++;
			else categoricalCount++;
		});

		var agg = _.some(fields, function (f) {
			var a = f.aggregateFunction ? (ko.isObservable(f.aggregateFunction) ? f.aggregateFunction() : f.aggregateFunction) : '';
			return a && a !== 'None' && a !== '';
		});

		if (hasDate && numericCount >= 1 && agg) {
			self.smartSuggestion('Tip: You have date + numeric data \u2014 a Line chart is great for showing trends over time');
			self.suggestedType('Line');
		} else if (categoricalCount >= 1 && numericCount >= 1 && agg) {
			if (categoricalCount === 1 && fields.length <= 6) {
				self.smartSuggestion('Tip: Categorical + numeric data \u2014 try a Bar chart to compare values, or Pie for proportions');
				self.suggestedType('Bar');
			} else {
				self.smartSuggestion('Tip: Multiple categories with values \u2014 a Summary table or Bar chart works well');
				self.suggestedType('Summary');
			}
		} else if (numericCount === 1 && fields.length === 1 && agg) {
			self.smartSuggestion('Tip: Single metric \u2014 try the KPI widget for a prominent display');
			self.suggestedType('Single');
		} else {
			self.smartSuggestion('');
			self.suggestedType('');
		}
	});

	self.applySuggestion = function () {
		if (self.suggestedType()) self.setReportType(self.suggestedType());
	};

	// ── More Visualizations ──
	var _svgBar = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect x="20" y="70" width="28" height="40" rx="2" fill="#0d6efd"/><rect x="58" y="40" width="28" height="70" rx="2" fill="#0d6efd"/><rect x="96" y="20" width="28" height="90" rx="2" fill="#0d6efd"/><rect x="134" y="55" width="28" height="55" rx="2" fill="#0d6efd"/><line x1="15" y1="112" x2="175" y2="112" stroke="#adb5bd" stroke-width="1"/><line x1="15" y1="10" x2="15" y2="112" stroke="#adb5bd" stroke-width="1"/><text x="30" y="8" font-size="8" fill="#6c757d">Sales by Region</text></svg>';
	var _svgBarH = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect x="30" y="12" width="120" height="18" rx="2" fill="#0d6efd"/><rect x="30" y="38" width="90" height="18" rx="2" fill="#0d6efd"/><rect x="30" y="64" width="150" height="18" rx="2" fill="#0d6efd"/><rect x="30" y="90" width="60" height="18" rx="2" fill="#0d6efd"/><line x1="28" y1="8" x2="28" y2="112" stroke="#adb5bd" stroke-width="1"/><line x1="28" y1="112" x2="185" y2="112" stroke="#adb5bd" stroke-width="1"/></svg>';
	var _svgBarS = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect x="20" y="30" width="28" height="50" rx="0" fill="#0d6efd"/><rect x="20" y="80" width="28" height="30" rx="0" fill="#6ea8fe"/><rect x="58" y="15" width="28" height="55" rx="0" fill="#0d6efd"/><rect x="58" y="70" width="28" height="40" rx="0" fill="#6ea8fe"/><rect x="96" y="40" width="28" height="40" rx="0" fill="#0d6efd"/><rect x="96" y="80" width="28" height="30" rx="0" fill="#6ea8fe"/><rect x="134" y="25" width="28" height="45" rx="0" fill="#0d6efd"/><rect x="134" y="70" width="28" height="40" rx="0" fill="#6ea8fe"/><line x1="15" y1="112" x2="175" y2="112" stroke="#adb5bd" stroke-width="1"/></svg>';
	var _svgPolar = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><circle cx="100" cy="60" r="48" fill="none" stroke="#dee2e6" stroke-width="0.5"/><circle cx="100" cy="60" r="36" fill="none" stroke="#dee2e6" stroke-width="0.5"/><circle cx="100" cy="60" r="24" fill="none" stroke="#dee2e6" stroke-width="0.5"/><circle cx="100" cy="60" r="12" fill="none" stroke="#dee2e6" stroke-width="0.5"/><path d="M100,60 L100,12 A48,48 0 0,1 148,60 Z" fill="#0d6efd" opacity="0.6"/><path d="M100,60 L100,18 A42,42 0 0,1 142,60 Z" fill="#6ea8fe" opacity="0.6"/><path d="M100,60 L148,60 A48,48 0 0,1 100,108 Z" fill="#0d6efd" opacity="0.6"/><path d="M100,60 L138,60 A38,38 0 0,1 100,98 Z" fill="#6ea8fe" opacity="0.6"/><path d="M100,60 L100,108 A48,48 0 0,1 52,60 Z" fill="#0d6efd" opacity="0.6"/><path d="M100,60 L100,90 A30,30 0 0,1 70,60 Z" fill="#6ea8fe" opacity="0.6"/><path d="M100,60 L52,60 A48,48 0 0,1 100,12 Z" fill="#0d6efd" opacity="0.6"/><path d="M100,60 L64,60 A36,36 0 0,1 100,24 Z" fill="#6ea8fe" opacity="0.6"/></svg>';
	var _svgLine = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><polyline points="20,80 55,50 90,60 125,25 160,35 180,15" fill="none" stroke="#0d6efd" stroke-width="2.5"/><circle cx="20" cy="80" r="3" fill="#0d6efd"/><circle cx="55" cy="50" r="3" fill="#0d6efd"/><circle cx="90" cy="60" r="3" fill="#0d6efd"/><circle cx="125" cy="25" r="3" fill="#0d6efd"/><circle cx="160" cy="35" r="3" fill="#0d6efd"/><circle cx="180" cy="15" r="3" fill="#0d6efd"/><line x1="15" y1="105" x2="185" y2="105" stroke="#adb5bd" stroke-width="1"/><line x1="15" y1="5" x2="15" y2="105" stroke="#adb5bd" stroke-width="1"/></svg>';
	var _svgArea = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><polygon points="20,95 55,60 90,70 125,35 160,45 180,25 180,105 20,105" fill="#0d6efd" opacity="0.2"/><polyline points="20,95 55,60 90,70 125,35 160,45 180,25" fill="none" stroke="#0d6efd" stroke-width="2"/><line x1="15" y1="105" x2="185" y2="105" stroke="#adb5bd" stroke-width="1"/><line x1="15" y1="5" x2="15" y2="105" stroke="#adb5bd" stroke-width="1"/></svg>';
	var _svgPie = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><path d="M100,60 L100,15 A45,45 0 0,1 138,38 Z" fill="#0d6efd"/><path d="M100,60 L138,38 A45,45 0 0,1 140,80 Z" fill="#6ea8fe"/><path d="M100,60 L140,80 A45,45 0 0,1 80,100 Z" fill="#0a58ca"/><path d="M100,60 L80,100 A45,45 0 0,1 60,40 Z" fill="#9ec5fe"/><path d="M100,60 L60,40 A45,45 0 0,1 100,15 Z" fill="#3d8bfd"/></svg>';
	var _svgDonut = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><path d="M100,60 L100,15 A45,45 0 0,1 138,38 Z" fill="#0d6efd"/><path d="M100,60 L138,38 A45,45 0 0,1 140,80 Z" fill="#6ea8fe"/><path d="M100,60 L140,80 A45,45 0 0,1 80,100 Z" fill="#0a58ca"/><path d="M100,60 L80,100 A45,45 0 0,1 60,40 Z" fill="#9ec5fe"/><path d="M100,60 L60,40 A45,45 0 0,1 100,15 Z" fill="#3d8bfd"/><circle cx="100" cy="60" r="22" fill="white"/></svg>';
	var _svgCombo = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect x="25" y="55" width="22" height="50" rx="2" fill="#0d6efd"/><rect x="62" y="35" width="22" height="70" rx="2" fill="#0d6efd"/><rect x="99" y="45" width="22" height="60" rx="2" fill="#0d6efd"/><rect x="136" y="25" width="22" height="80" rx="2" fill="#0d6efd"/><polyline points="36,45 73,28 110,35 147,18" fill="none" stroke="#dc3545" stroke-width="2.5"/><circle cx="36" cy="45" r="3" fill="#dc3545"/><circle cx="73" cy="28" r="3" fill="#dc3545"/><circle cx="110" cy="35" r="3" fill="#dc3545"/><circle cx="147" cy="18" r="3" fill="#dc3545"/><line x1="15" y1="107" x2="175" y2="107" stroke="#adb5bd" stroke-width="1"/></svg>';
	var _svgList = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect x="15" y="10" width="170" height="18" rx="2" fill="#0d6efd" opacity="0.15"/><text x="20" y="23" font-size="9" font-weight="bold" fill="#0d6efd">Name</text><text x="80" y="23" font-size="9" font-weight="bold" fill="#0d6efd">Amount</text><text x="140" y="23" font-size="9" font-weight="bold" fill="#0d6efd">Date</text><line x1="15" y1="30" x2="185" y2="30" stroke="#dee2e6" stroke-width="0.5"/><text x="20" y="44" font-size="8" fill="#495057">Acme Corp</text><text x="80" y="44" font-size="8" fill="#495057">$12,400</text><text x="140" y="44" font-size="8" fill="#495057">Jan 15</text><line x1="15" y1="50" x2="185" y2="50" stroke="#dee2e6" stroke-width="0.5"/><text x="20" y="64" font-size="8" fill="#495057">Beta Inc</text><text x="80" y="64" font-size="8" fill="#495057">$8,200</text><text x="140" y="64" font-size="8" fill="#495057">Feb 03</text><line x1="15" y1="70" x2="185" y2="70" stroke="#dee2e6" stroke-width="0.5"/><text x="20" y="84" font-size="8" fill="#495057">Gamma LLC</text><text x="80" y="84" font-size="8" fill="#495057">$15,600</text><text x="140" y="84" font-size="8" fill="#495057">Mar 22</text><line x1="15" y1="90" x2="185" y2="90" stroke="#dee2e6" stroke-width="0.5"/><text x="20" y="104" font-size="8" fill="#495057">Delta Co</text><text x="80" y="104" font-size="8" fill="#495057">$6,300</text><text x="140" y="104" font-size="8" fill="#495057">Apr 10</text></svg>';
	var _svgSummary = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect x="15" y="10" width="170" height="18" rx="2" fill="#0d6efd" opacity="0.15"/><text x="20" y="23" font-size="9" font-weight="bold" fill="#0d6efd">Category</text><text x="100" y="23" font-size="9" font-weight="bold" fill="#0d6efd">Sum</text><text x="150" y="23" font-size="9" font-weight="bold" fill="#0d6efd">Count</text><line x1="15" y1="30" x2="185" y2="30" stroke="#dee2e6" stroke-width="0.5"/><text x="20" y="44" font-size="8" font-weight="bold" fill="#495057">Electronics</text><line x1="15" y1="50" x2="185" y2="50" stroke="#dee2e6" stroke-width="0.5"/><text x="30" y="63" font-size="8" fill="#6c757d">Laptops</text><text x="100" y="63" font-size="8" fill="#495057">$24,500</text><text x="155" y="63" font-size="8" fill="#495057">18</text><line x1="15" y1="69" x2="185" y2="69" stroke="#dee2e6" stroke-width="0.5"/><text x="30" y="82" font-size="8" fill="#6c757d">Phones</text><text x="100" y="82" font-size="8" fill="#495057">$18,200</text><text x="155" y="82" font-size="8" fill="#495057">32</text><line x1="15" y1="88" x2="185" y2="88" stroke="#dee2e6" stroke-width="0.5"/><rect x="15" y="93" width="170" height="18" rx="2" fill="#e9ecef"/><text x="20" y="106" font-size="8" font-weight="bold" fill="#495057">Total</text><text x="100" y="106" font-size="8" font-weight="bold" fill="#495057">$42,700</text><text x="155" y="106" font-size="8" font-weight="bold" fill="#495057">50</text></svg>';
	var _svgKpi = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect x="20" y="15" width="160" height="90" rx="8" fill="#f8f9fa" stroke="#dee2e6" stroke-width="1"/><text x="100" y="50" font-size="10" fill="#6c757d" text-anchor="middle">Total Revenue</text><text x="100" y="82" font-size="28" font-weight="bold" fill="#0d6efd" text-anchor="middle">$124.5K</text><text x="100" y="98" font-size="9" fill="#198754" text-anchor="middle">+12.3% vs last month</text></svg>';
	var _svgPivot = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect x="10" y="8" width="40" height="16" rx="2" fill="#e9ecef"/><rect x="55" y="8" width="40" height="16" rx="2" fill="#0d6efd" opacity="0.15"/><rect x="100" y="8" width="40" height="16" rx="2" fill="#0d6efd" opacity="0.15"/><rect x="145" y="8" width="40" height="16" rx="2" fill="#0d6efd" opacity="0.15"/><text x="62" y="20" font-size="7" fill="#0d6efd">Q1</text><text x="107" y="20" font-size="7" fill="#0d6efd">Q2</text><text x="152" y="20" font-size="7" fill="#0d6efd">Q3</text><rect x="10" y="28" width="40" height="16" rx="0" fill="#0d6efd" opacity="0.08"/><text x="14" y="39" font-size="7" fill="#495057">Widgets</text><text x="68" y="39" font-size="7" fill="#495057">450</text><text x="113" y="39" font-size="7" fill="#495057">520</text><text x="158" y="39" font-size="7" fill="#495057">480</text><rect x="10" y="48" width="40" height="16" rx="0" fill="#0d6efd" opacity="0.08"/><text x="14" y="59" font-size="7" fill="#495057">Gadgets</text><text x="68" y="59" font-size="7" fill="#495057">310</text><text x="113" y="59" font-size="7" fill="#495057">290</text><text x="158" y="59" font-size="7" fill="#495057">380</text><rect x="10" y="68" width="40" height="16" rx="0" fill="#0d6efd" opacity="0.08"/><text x="14" y="79" font-size="7" fill="#495057">Tools</text><text x="68" y="79" font-size="7" fill="#495057">180</text><text x="113" y="79" font-size="7" fill="#495057">210</text><text x="158" y="79" font-size="7" fill="#495057">195</text><line x1="10" y1="26" x2="185" y2="26" stroke="#dee2e6" stroke-width="0.5"/><line x1="52" y1="8" x2="52" y2="86" stroke="#dee2e6" stroke-width="0.5"/></svg>';
	var _svgMap = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect width="200" height="120" fill="#dbeafe" rx="4"/>' +
		'<path d="M18,42 L22,38 L28,36 L30,32 L26,28 L28,24 L34,22 L38,26 L42,24 L44,28 L48,26 L52,22 L56,24 L58,28 L54,34 L50,38 L46,36 L44,40 L48,44 L52,46 L50,50 L46,52 L42,48 L38,50 L34,48 L30,52 L24,50 L20,46 Z" fill="#9ec5fe" stroke="#6ea8fe" stroke-width="0.5"/>' +
		'<path d="M90,18 L96,16 L102,14 L110,16 L118,14 L124,18 L126,24 L122,30 L118,34 L124,38 L128,44 L124,48 L118,46 L112,42 L106,44 L100,48 L94,50 L88,46 L84,42 L80,46 L76,42 L78,36 L82,30 L86,26 L88,22 Z" fill="#9ec5fe" stroke="#6ea8fe" stroke-width="0.5"/>' +
		'<path d="M130,20 L138,18 L146,20 L154,18 L162,22 L168,28 L172,34 L176,30 L180,34 L178,40 L174,46 L168,50 L162,48 L156,52 L150,56 L144,54 L138,50 L132,46 L128,40 L126,34 L128,28 Z" fill="#9ec5fe" stroke="#6ea8fe" stroke-width="0.5"/>' +
		'<path d="M86,58 L92,56 L98,58 L104,62 L108,68 L112,74 L108,80 L102,84 L96,82 L90,78 L86,72 L84,66 Z" fill="#9ec5fe" stroke="#6ea8fe" stroke-width="0.5"/>' +
		'<path d="M150,62 L158,58 L166,60 L172,66 L176,72 L180,80 L176,86 L170,90 L162,92 L154,88 L148,82 L146,74 L148,68 Z" fill="#9ec5fe" stroke="#6ea8fe" stroke-width="0.5"/>' +
		'<circle cx="36" cy="38" r="4" fill="#dc3545" opacity="0.85"/><circle cx="42" cy="42" r="3" fill="#dc3545" opacity="0.85"/>' +
		'<circle cx="106" cy="32" r="5" fill="#dc3545" opacity="0.85"/><circle cx="118" cy="40" r="3.5" fill="#dc3545" opacity="0.85"/>' +
		'<circle cx="152" cy="36" r="4" fill="#dc3545" opacity="0.85"/><circle cx="168" cy="44" r="3" fill="#dc3545" opacity="0.85"/>' +
		'<circle cx="98" cy="68" r="3" fill="#dc3545" opacity="0.85"/><circle cx="164" cy="76" r="3.5" fill="#dc3545" opacity="0.85"/></svg>';
	var _svgHeatMap = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect width="200" height="120" fill="#dbeafe" rx="4"/>' +
		'<path d="M18,42 L22,38 L28,36 L30,32 L26,28 L28,24 L34,22 L38,26 L42,24 L44,28 L48,26 L52,22 L56,24 L58,28 L54,34 L50,38 L46,36 L44,40 L48,44 L52,46 L50,50 L46,52 L42,48 L38,50 L34,48 L30,52 L24,50 L20,46 Z" fill="#9ec5fe" stroke="#6ea8fe" stroke-width="0.5"/>' +
		'<path d="M90,18 L96,16 L102,14 L110,16 L118,14 L124,18 L126,24 L122,30 L118,34 L124,38 L128,44 L124,48 L118,46 L112,42 L106,44 L100,48 L94,50 L88,46 L84,42 L80,46 L76,42 L78,36 L82,30 L86,26 L88,22 Z" fill="#9ec5fe" stroke="#6ea8fe" stroke-width="0.5"/>' +
		'<path d="M130,20 L138,18 L146,20 L154,18 L162,22 L168,28 L172,34 L176,30 L180,34 L178,40 L174,46 L168,50 L162,48 L156,52 L150,56 L144,54 L138,50 L132,46 L128,40 L126,34 L128,28 Z" fill="#9ec5fe" stroke="#6ea8fe" stroke-width="0.5"/>' +
		'<path d="M86,58 L92,56 L98,58 L104,62 L108,68 L112,74 L108,80 L102,84 L96,82 L90,78 L86,72 L84,66 Z" fill="#9ec5fe" stroke="#6ea8fe" stroke-width="0.5"/>' +
		'<path d="M150,62 L158,58 L166,60 L172,66 L176,72 L180,80 L176,86 L170,90 L162,92 L154,88 L148,82 L146,74 L148,68 Z" fill="#9ec5fe" stroke="#6ea8fe" stroke-width="0.5"/>' +
		'<circle cx="38" cy="38" r="18" fill="#dc3545" opacity="0.25"/><circle cx="38" cy="38" r="10" fill="#dc3545" opacity="0.35"/>' +
		'<circle cx="108" cy="32" r="22" fill="#dc3545" opacity="0.2"/><circle cx="108" cy="32" r="12" fill="#dc3545" opacity="0.35"/>' +
		'<circle cx="155" cy="38" r="16" fill="#fd7e14" opacity="0.25"/><circle cx="155" cy="38" r="8" fill="#fd7e14" opacity="0.4"/>' +
		'<circle cx="165" cy="75" r="14" fill="#ffc107" opacity="0.3"/><circle cx="165" cy="75" r="7" fill="#ffc107" opacity="0.4"/></svg>';
	var _svgTreemap = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect x="10" y="10" width="110" height="65" rx="2" fill="#0d6efd"/><rect x="125" y="10" width="65" height="35" rx="2" fill="#6ea8fe"/><rect x="125" y="50" width="65" height="25" rx="2" fill="#3d8bfd"/><rect x="10" y="80" width="70" height="30" rx="2" fill="#9ec5fe"/><rect x="85" y="80" width="50" height="30" rx="2" fill="#0a58ca"/><rect x="140" y="80" width="50" height="30" rx="2" fill="#6ea8fe" opacity="0.7"/><text x="50" y="48" font-size="9" fill="white" text-anchor="middle">Product A</text><text x="157" y="32" font-size="7" fill="white" text-anchor="middle">Product B</text></svg>';
	var _svgScatter = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><line x1="20" y1="105" x2="185" y2="105" stroke="#adb5bd" stroke-width="1"/><line x1="20" y1="10" x2="20" y2="105" stroke="#adb5bd" stroke-width="1"/><circle cx="40" cy="80" r="4" fill="#0d6efd" opacity="0.7"/><circle cx="60" cy="65" r="4" fill="#0d6efd" opacity="0.7"/><circle cx="55" cy="75" r="4" fill="#0d6efd" opacity="0.7"/><circle cx="85" cy="50" r="4" fill="#0d6efd" opacity="0.7"/><circle cx="100" cy="40" r="4" fill="#0d6efd" opacity="0.7"/><circle cx="95" cy="55" r="4" fill="#0d6efd" opacity="0.7"/><circle cx="120" cy="35" r="4" fill="#0d6efd" opacity="0.7"/><circle cx="140" cy="25" r="4" fill="#0d6efd" opacity="0.7"/><circle cx="130" cy="45" r="4" fill="#0d6efd" opacity="0.7"/><circle cx="160" cy="20" r="4" fill="#0d6efd" opacity="0.7"/><circle cx="75" cy="60" r="4" fill="#0d6efd" opacity="0.7"/><line x1="35" y1="85" x2="165" y2="18" stroke="#dc3545" stroke-width="1" stroke-dasharray="4"/></svg>';
	var _svgGauge = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><path d="M40,90 A60,60 0 0,1 160,90" fill="none" stroke="#e9ecef" stroke-width="14" stroke-linecap="round"/><path d="M40,90 A60,60 0 0,1 136,42" fill="none" stroke="#198754" stroke-width="14" stroke-linecap="round"/><text x="100" y="85" font-size="22" font-weight="bold" fill="#495057" text-anchor="middle">73%</text><text x="100" y="100" font-size="8" fill="#6c757d" text-anchor="middle">Performance</text></svg>';
	var _svgHalfGauge = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><path d="M40,95 A60,60 0 0,1 160,95" fill="none" stroke="#e9ecef" stroke-width="16" stroke-linecap="round"/><path d="M40,95 A60,60 0 0,1 142,53" fill="none" stroke="#0d6efd" stroke-width="16" stroke-linecap="round"/><text x="100" y="92" font-size="20" font-weight="bold" text-anchor="middle" fill="#333">72%</text></svg>';
	var _svgProgressBar = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><text x="20" y="45" font-size="18" font-weight="bold" fill="#333">72%</text><rect x="20" y="58" width="160" height="18" rx="9" fill="#e9ecef"/><rect x="20" y="58" width="115" height="18" rx="9" fill="#0d6efd"/><text x="180" y="95" font-size="10" text-anchor="end" fill="#888">of 100</text></svg>';
	var _svgFunnel = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><polygon points="20,15 180,15 170,35 30,35" fill="#0d6efd"/><polygon points="35,40 165,40 150,60 50,60" fill="#3d8bfd"/><polygon points="55,65 145,65 135,85 65,85" fill="#6ea8fe"/><polygon points="70,90 130,90 120,110 80,110" fill="#9ec5fe"/><text x="100" y="28" font-size="8" fill="white" text-anchor="middle">Leads: 1000</text><text x="100" y="53" font-size="8" fill="white" text-anchor="middle">Qualified: 450</text><text x="100" y="78" font-size="8" fill="white" text-anchor="middle">Proposals: 180</text><text x="100" y="103" font-size="7" fill="#0d6efd" text-anchor="middle">Won: 45</text></svg>';
	var _svgRadar = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><polygon points="100,20 155,45 145,90 55,90 45,45" fill="none" stroke="#dee2e6" stroke-width="0.5"/><polygon points="100,35 140,52 133,82 67,82 60,52" fill="none" stroke="#dee2e6" stroke-width="0.5"/><polygon points="100,50 125,60 120,75 80,75 75,60" fill="none" stroke="#dee2e6" stroke-width="0.5"/><polygon points="100,28 148,50 125,88 60,78 52,42" fill="#0d6efd" opacity="0.2" stroke="#0d6efd" stroke-width="1.5"/><circle cx="100" cy="28" r="2.5" fill="#0d6efd"/><circle cx="148" cy="50" r="2.5" fill="#0d6efd"/><circle cx="125" cy="88" r="2.5" fill="#0d6efd"/><circle cx="60" cy="78" r="2.5" fill="#0d6efd"/><circle cx="52" cy="42" r="2.5" fill="#0d6efd"/></svg>';
	var _svgWaterfall = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect x="15" y="25" width="24" height="80" rx="2" fill="#0d6efd"/><rect x="48" y="25" width="24" height="30" rx="2" fill="#198754"/><line x1="48" y1="55" x2="72" y2="55" stroke="#adb5bd" stroke-width="0.5" stroke-dasharray="2"/><rect x="81" y="35" width="24" height="20" rx="2" fill="#198754"/><rect x="114" y="55" width="24" height="25" rx="2" fill="#dc3545"/><rect x="147" y="20" width="24" height="85" rx="2" fill="#0d6efd"/><line x1="10" y1="107" x2="180" y2="107" stroke="#adb5bd" stroke-width="1"/></svg>';
	var _svgSunburst = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><circle cx="100" cy="60" r="45" fill="none" stroke="#dee2e6" stroke-width="0.5"/><path d="M100,60 L100,15 A45,45 0 0,1 145,60 Z" fill="#0d6efd" opacity="0.3"/><path d="M100,60 L145,60 A45,45 0 0,1 100,105 Z" fill="#6ea8fe" opacity="0.3"/><path d="M100,60 L100,105 A45,45 0 0,1 55,60 Z" fill="#0a58ca" opacity="0.3"/><path d="M100,60 L55,60 A45,45 0 0,1 100,15 Z" fill="#3d8bfd" opacity="0.3"/><circle cx="100" cy="60" r="25" fill="white"/><path d="M100,60 L100,35 A25,25 0 0,1 125,60 Z" fill="#0d6efd" opacity="0.5"/><path d="M100,60 L125,60 A25,25 0 0,1 100,85 Z" fill="#6ea8fe" opacity="0.5"/><path d="M100,60 L100,85 A25,25 0 0,1 75,60 Z" fill="#0a58ca" opacity="0.5"/><path d="M100,60 L75,60 A25,25 0 0,1 100,35 Z" fill="#3d8bfd" opacity="0.5"/><circle cx="100" cy="60" r="10" fill="white"/></svg>';
	var _svgHtml = '<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg"><rect x="15" y="10" width="170" height="100" rx="4" fill="#f8f9fa" stroke="#dee2e6" stroke-width="1"/><text x="25" y="30" font-size="9" fill="#0d6efd" font-family="monospace">&lt;div class=&quot;card&quot;&gt;</text><text x="35" y="45" font-size="9" fill="#495057" font-family="monospace">&lt;h2&gt;{{Title}}&lt;/h2&gt;</text><text x="35" y="60" font-size="9" fill="#495057" font-family="monospace">&lt;p&gt;{{Value}}&lt;/p&gt;</text><text x="25" y="75" font-size="9" fill="#0d6efd" font-family="monospace">&lt;/div&gt;</text><rect x="25" y="82" width="60" height="20" rx="3" fill="#0d6efd" opacity="0.1" stroke="#0d6efd" stroke-width="0.5"/><text x="35" y="96" font-size="8" fill="#0d6efd">Preview</text></svg>';

	self.moreChartTypes = [
		{ category: 'Basic', id: 'Bar', name: 'Bar Chart', icon: 'fa-bar-chart', desc: 'Compare values across categories', available: true,
			detail: 'Vertical bars compare values across different categories. Great for showing rankings, comparisons, and distributions.',
			bestFor: 'Sales by region, product comparison, monthly totals',
			needs: '1 categorical field + 1 numeric field with aggregate (Sum, Count, etc.)',
			svg: _svgBar },
		{ category: 'Basic', id: 'Bar-horizontal', name: 'Horizontal Bar', icon: 'fa-bars', desc: 'Horizontal bars, great for long labels', available: true,
			detail: 'Same as bar chart but horizontal. Perfect when category names are long (e.g., product names, full addresses).',
			bestFor: 'Top 10 lists, long category names, survey responses',
			needs: '1 categorical field + 1 numeric field with aggregate',
			svg: _svgBarH,
			modifier: function () { self.setReportType('Bar'); self.barChartHorizontal(true); } },
		{ category: 'Basic', id: 'Bar-stacked', name: 'Stacked Bar', icon: 'fa-tasks', desc: 'Show composition within categories', available: true,
			detail: 'Bars are divided into colored segments showing how each category is composed. Use "Group in Graph" on a second field to create segments.',
			bestFor: 'Revenue by product per quarter, expenses breakdown, composition analysis',
			needs: '1 categorical field + 1 numeric field + 1 field set to "Group in Graph"',
			svg: _svgBarS,
			modifier: function () { self.setReportType('Bar'); self.barChartStacked(true); } },
		{ category: 'Basic', id: 'Line', name: 'Line Chart', icon: 'fa-line-chart', desc: 'Show trends and changes over time', available: true,
			detail: 'Connect data points with lines to show trends, patterns, and changes over a continuous axis (usually time).',
			bestFor: 'Monthly revenue trends, daily user counts, year-over-year comparison',
			needs: '1 date/time field (grouped) + 1 numeric field with aggregate',
			svg: _svgLine },
		{ category: 'Basic', id: 'Line-area', name: 'Area Chart', icon: 'fa-area-chart', desc: 'Line with filled area, shows volume', available: true,
			detail: 'Like a line chart but the area beneath is filled, emphasizing the magnitude of values over time.',
			bestFor: 'Revenue volume, cumulative totals, stacked area comparisons',
			needs: '1 date/time field (grouped) + 1 numeric field with aggregate',
			svg: _svgArea,
			modifier: function () { self.setReportType('Line'); self.lineChartArea(true); } },
		{ category: 'Basic', id: 'Pie', name: 'Pie Chart', icon: 'fa-pie-chart', desc: 'Show proportions of a whole', available: true,
			detail: 'Circular chart divided into slices showing percentage of a whole. Best with fewer than 8 categories.',
			bestFor: 'Market share, budget allocation, status distribution',
			needs: '1 categorical field + 1 numeric field with aggregate. Keep categories under 8 for readability.',
			svg: _svgPie },
		{ category: 'Basic', id: 'Pie-donut', name: 'Donut Chart', icon: 'fa-circle-o', desc: 'Pie with center cutout, modern look', available: true,
			detail: 'A pie chart with a hollow center. Looks more modern and the center can conceptually hold a total or label.',
			bestFor: 'Same as pie chart, but with a cleaner modern aesthetic',
			needs: '1 categorical field + 1 numeric field with aggregate',
			svg: _svgDonut,
			modifier: function () { self.setReportType('Pie'); self.pieChartDonut(true); } },
		{ category: 'Basic', id: 'Combo', name: 'Combo Chart', icon: 'fa-signal', desc: 'Mix bar and line in one chart', available: true,
			detail: 'Combine bars and lines in one chart. Use "Series Type" in field settings to set each series as bar or line.',
			bestFor: 'Revenue (bars) vs profit margin % (line), quantity vs average price',
			needs: '1 categorical field + 2+ numeric fields. Set Series Type per field in Field Settings.',
			svg: _svgCombo },
		{ category: 'Tables & KPI', id: 'List', name: 'Data List', icon: 'fa-list-alt', desc: 'Detailed tabular rows', available: true,
			detail: 'A flat table showing every row of data. Supports sorting, paging, drilldown, conditional formatting, and export.',
			bestFor: 'Order details, customer lists, transaction logs, any detailed record view',
			needs: 'Any fields. No aggregate functions needed.',
			svg: _svgList },
		{ category: 'Tables & KPI', id: 'Summary', name: 'Summary', icon: 'fa-table', desc: 'Grouped table with aggregates', available: true,
			detail: 'Groups data by one or more fields and shows aggregate values (Sum, Count, Avg). Supports totals row and sub-grouping.',
			bestFor: 'Sales by category, monthly summaries, employee performance rollups',
			needs: 'At least 1 field set to "Group" + 1 field with aggregate (Sum, Count, etc.)',
			svg: _svgSummary },
		{ category: 'Tables & KPI', id: 'Single', name: 'KPI Widget', icon: 'fa-window-maximize', desc: 'Single metric, big number display', available: true,
			detail: 'Displays a single big number prominently \u2014 perfect for dashboards. Customize font size, color, and background.',
			bestFor: 'Total revenue, active users count, average order value',
			needs: '1 numeric field with an aggregate function (Sum, Count, Avg, etc.)',
			svg: _svgKpi },
		{ category: 'Tables & KPI', id: 'Pivot', name: 'Transpose', icon: 'fa-random', desc: 'Transposed table layout', available: true,
			detail: 'Creates a transposed table with the first field used to Transpose the rows as columns.',
			bestFor: 'Sales by product AND by month, region vs category matrix',
			needs: '1 field set to "Group" (rows) + 1 field set to "Transpose" (columns)',
			svg: _svgPivot },
		{ category: 'Tables & KPI', id: 'Matrix', name: 'Matrix', icon: 'fa-th', desc: 'Rows x columns with totals, drag fields to rearrange', available: true,
			detail: 'Cross-tab of row fields by column fields with aggregated values, subtotals and grand totals. Drag fields between Rows, Columns and Values, also while viewing the report.',
			bestFor: 'Sales by region and month, counts by status and owner, any two-way breakdown',
			needs: 'At least 1 field in Rows or Columns + 1 field in Values (Sum, Count, Avg, etc.)',
			svg: _svgPivot },
		{ category: 'Geographic', id: 'Map', name: 'Map', icon: 'fa-globe', desc: 'Plot data on a geographic map', available: true,
			detail: 'Plots data points on an interactive map using latitude/longitude or region names. Supports choropleth coloring.',
			bestFor: 'Store locations, sales by state/country, geographic distribution',
			needs: 'Fields with geographic data (lat/long, country names, or state codes)',
			svg: _svgMap },
		{ category: 'Geographic', id: 'HeatMap', name: 'Heat Map', icon: 'fa-map', desc: 'Geographic intensity visualization', available: true,
			detail: 'Shows data density/intensity on a map with color gradients. Hot spots glow brighter.',
			bestFor: 'Customer density, incident hotspots, delivery concentration areas',
			needs: 'Latitude + Longitude numeric fields + optional intensity value field',
			svg: _svgHeatMap },
		{ category: 'Advanced', id: 'Treemap', name: 'Treemap', icon: 'fa-window-restore', desc: 'Hierarchical nested rectangles', available: true,
			detail: 'Displays hierarchical data as nested rectangles. Size represents value, color represents category.',
			bestFor: 'Budget breakdown, disk usage, organizational hierarchy with values',
			needs: '1 categorical field + 1 numeric field with aggregate',
			svg: _svgTreemap },
		{ category: 'Advanced', id: 'Radar', name: 'Radar / Spider', icon: 'fa-snowflake-o', desc: 'Compare multiple dimensions', available: true,
			detail: 'Plots multiple variables on axes radiating from a center point. Great for comparing profiles across many dimensions.',
			bestFor: 'Product feature comparison, employee skill assessment, multi-criteria scoring',
			needs: '1 categorical field + 3 or more numeric fields with aggregates (Sum, Count, Avg, etc.)',
			svg: _svgRadar },
		{ category: 'Advanced', id: 'Polar', name: 'Polar Stacked Bar', icon: 'fa-bullseye', desc: 'Stacked bars on a circular polar axis', available: true,
			detail: 'Stacked bar chart wrapped around a circular polar coordinate system. Creates a striking radial layout that emphasizes cyclical patterns or compares categories in a compact circular form.',
			bestFor: 'Weekday/monthly comparisons, cyclical data, compact multi-series comparison',
			needs: '1 categorical field + 2 or more numeric fields with aggregates',
			svg: _svgPolar },
		{ category: 'Advanced', id: 'Scatter', name: 'Scatter Plot', icon: 'fa-braille', desc: 'Show correlation between two numeric fields', available: false,
			detail: 'Plots individual data points on X/Y axes to reveal correlations, clusters, and outliers between two numeric variables.',
			bestFor: 'Price vs quantity, age vs income, any two-variable correlation',
			needs: '2 numeric fields (one for each axis)',
			svg: _svgScatter },
		{ category: 'Advanced', id: 'Gauge', name: 'Gauge', icon: 'fa-tachometer', desc: 'Single value against a target range', available: true,
			detail: 'A speedometer-style gauge showing a single value between a min and max. Switch the style to Half Circle, Progress Ring or Progress Bar in the chart options.',
			bestFor: 'Achievement vs target, system health %, completion rate',
			needs: '1 numeric field with aggregate. Add a 2nd numeric field to use it as the target (max), otherwise set Min/Max in the chart options.',
			svg: _svgGauge,
			modifier: function () { self.setReportType('Gauge'); self.gaugeOptions.style('gauge'); } },
		{ category: 'Advanced', id: 'Gauge-half', name: 'Half Circle Gauge', icon: 'fa-adjust', desc: 'Progress toward a target on a half circle', available: true,
			detail: 'A half circle that fills up as the value approaches the target, with the value in the middle. Great for dashboards.',
			bestFor: 'Sales vs quota, percent complete, goal tracking',
			needs: '1 numeric field with aggregate. Add a 2nd numeric field to use it as the target (max), otherwise set Min/Max in the chart options.',
			svg: _svgHalfGauge,
			modifier: function () { self.setReportType('Gauge'); self.gaugeOptions.style('half'); } },
		{ category: 'Advanced', id: 'Gauge-bar', name: 'Progress Bar', icon: 'fa-tasks', desc: 'Progress toward a target as a bar', available: true,
			detail: 'A horizontal bar that fills up as the value approaches the target. Compact, and reads well in small dashboard widgets.',
			bestFor: 'Percent complete, budget used, tickets closed vs target',
			needs: '1 numeric field with aggregate. Add a 2nd numeric field to use it as the target (max), otherwise set Min/Max in the chart options.',
			svg: _svgProgressBar,
			modifier: function () { self.setReportType('Gauge'); self.gaugeOptions.style('bar'); } },
		{ category: 'Advanced', id: 'Funnel', name: 'Funnel', icon: 'fa-filter', desc: 'Sequential stages with drop-off', available: true,
			detail: 'Shows values decreasing through stages of a process. Each stage is narrower than the previous, showing conversion/drop-off.',
			bestFor: 'Sales pipeline, conversion funnel, recruitment process stages',
			needs: '1 categorical field (stages) + 1 numeric field with aggregate. Sorted largest first by default, or keep the report order in the chart options.',
			svg: _svgFunnel },
		{ category: 'Advanced', id: 'Waterfall', name: 'Waterfall', icon: 'fa-sort-amount-desc', desc: 'Show cumulative additions/subtractions', available: false,
			detail: 'Shows how an initial value is affected by a series of positive and negative changes, ending at a final value.',
			bestFor: 'Profit waterfall, budget variance, cash flow analysis',
			needs: '1 categorical field (steps) + 1 numeric field (positive/negative values)',
			svg: _svgWaterfall },
		{ category: 'Advanced', id: 'Sunburst', name: 'Sunburst', icon: 'fa-sun-o', desc: 'Multi-level hierarchical ring chart', available: false,
			detail: 'A multi-ring donut chart showing hierarchical data. Inner rings are parent categories, outer rings are children.',
			bestFor: 'Organization hierarchy, product category drill-down, file system visualization',
			needs: '2+ categorical fields (hierarchy levels) + 1 numeric field',
			svg: _svgSunburst },
		{ category: 'Custom', id: 'Html', name: 'Custom HTML', icon: 'fa-code', desc: 'Full custom HTML template', available: true,
			detail: 'Write your own HTML template with full control. Use data binding tokens to inject field values. Supports CSS, images, and custom layouts.',
			bestFor: 'Custom invoices, branded reports, letter-style layouts, complex cards',
			needs: 'HTML/CSS knowledge. Use {{FieldName}} tokens to inject data.',
			svg: _svgHtml }
	];

	self.moreChartCategories = ko.computed(function () {
		var cats = [];
		var seen = {};
		_.forEach(self.moreChartTypes, function (t) {
			if (!seen[t.category]) { cats.push(t.category); seen[t.category] = true; }
		});
		return cats;
	});

	var stripChartTypes = ['List', 'Summary', 'Matrix', 'Bar', 'Pie', 'Line', 'Combo', 'Html', 'Map', 'Single'];
	var shortChartNames = { 'HeatMap': 'Heat Map', 'Radar': 'Radar', 'Polar': 'Polar', 'Gauge-half': 'Half Gauge', 'Gauge-bar': 'Progress' };
	self.extraChartType = ko.pureComputed(function () {
		var type = self.ReportType();
		if (!type || stripChartTypes.indexOf(type) >= 0 || type.indexOf('Map') === 0) return null;
		var id = type;
		if (type === 'Gauge') {
			var style = self.gaugeOptions.style();
			id = style === 'half' ? 'Gauge-half' : (style === 'bar' ? 'Gauge-bar' : 'Gauge');
		}
		var chart = _.find(self.moreChartTypes, { id: id }) || _.find(self.moreChartTypes, { id: type });
		return chart ? { id: chart.id, icon: chart.icon, name: shortChartNames[chart.id] || chart.name, title: chart.name, modifier: chart.modifier } : null;
	});
	self.selectExtraChartType = function () {
		var chart = self.extraChartType();
		if (!chart) return;
		if (chart.modifier) chart.modifier(); else self.setReportType(chart.id);
	};

	self.getChartsForCategory = function (category) {
		return _.filter(self.moreChartTypes, { category: category });
	};

	self.getChartPreviewSvg = function (chartId) {
		var chart = _.find(self.moreChartTypes, function (t) { return t.id === chartId; });
		return chart && chart.svg ? chart.svg : '';
	};

	self.getChartTooltip = function (chartId) {
		var chart = _.find(self.moreChartTypes, function (t) { return t.id === chartId; });
		if (!chart) return '';
		return '<div style="width:220px;padding:4px;">' +
			(chart.svg ? '<div style="background:#fff;border-radius:4px;padding:4px;margin-bottom:6px;">' + chart.svg + '</div>' : '') +
			'<div style="font-size:12px;font-weight:600;">' + chart.name + '</div>' +
			'<div style="font-size:11px;opacity:0.85;">' + chart.desc + '</div></div>';
	};

	self.selectedMoreChart = ko.observable(null);

	// Build chart cards programmatically — avoids all KO foreach/rebind issues
	self._renderMoreChartsGrid = function () {
		var grid = document.getElementById('moreChartsGridPanel');
		if (!grid) return;
		var html = '';
		var cats = self.moreChartCategories();
		cats.forEach(function (cat) {
			html += '<h6 class="text-muted text-uppercase small fw-bold mt-3 mb-2 px-3">' + _.escape(cat) + '</h6>';
			html += '<div class="row g-2 px-3">';
			var charts = self.getChartsForCategory(cat);
			charts.forEach(function (chart) {
				var classes = 'chart-card card h-100 text-center p-2';
				if (self.ReportType() === chart.id) classes += ' active-chart';
				if (!chart.available) classes += ' chart-card-disabled';
				html += '<div class="col-6 col-md-4">';
				html += '<div class="' + classes + '" style="cursor:pointer;" data-chart-id="' + _.escape(chart.id) + '">';
				html += '<div class="chart-card-icon mb-1"><i class="fa fa-2x ' + _.escape(chart.icon) + '"></i></div>';
				html += '<div class="fw-semibold small">' + _.escape(chart.name) + '</div>';
				html += '<div class="text-muted" style="font-size: 10px;">' + _.escape(chart.desc) + '</div>';
				if (!chart.available) {
					html += '<span class="badge bg-secondary mt-1" style="font-size: 9px;">Coming Soon</span>';
				}
				html += '</div></div>';
			});
			html += '</div>';
		});
		html += '<div class="pb-3"></div>';
		grid.innerHTML = html;

		// Wire up click handlers
		grid.querySelectorAll('.chart-card').forEach(function (card) {
			card.addEventListener('click', function () {
				var id = card.getAttribute('data-chart-id');
				var chart = _.find(self.moreChartTypes, function (t) { return t.id === id; });
				if (chart) self.selectMoreChart(chart);
			});
		});
	};

	self._renderMoreChartsDetail = function () {
		var panel = document.getElementById('moreChartsDetailPanel');
		if (!panel) return;
		var chart = self.selectedMoreChart();
		var html = '';
		if (chart) {
			html += '<div class="p-3">';
			html += '<div class="text-center mb-2">';
			html += '<h5 class="fw-bold mb-1">' + _.escape(chart.name) + '</h5>';
			html += '<span class="badge bg-light text-dark">' + _.escape(chart.category) + '</span>';
			html += '</div>';
			html += '<div class="mb-3 more-chart-preview-svg p-2">' + (chart.svg || '') + '</div>';
			html += '<p class="mb-3" style="font-size: 13px; line-height: 1.5;">' + _.escape(chart.detail || '') + '</p>';
			html += '<div class="mb-3"><div class="fw-semibold small text-uppercase text-muted mb-1"><i class="fa fa-lightbulb-o"></i> Best For</div>';
			html += '<p class="small mb-0" style="line-height: 1.5;">' + _.escape(chart.bestFor || '') + '</p></div>';
			html += '<div class="mb-3"><div class="fw-semibold small text-uppercase text-muted mb-1"><i class="fa fa-database"></i> Data Requirements</div>';
			html += '<p class="small mb-0" style="line-height: 1.5;">' + _.escape(chart.needs || '') + '</p></div>';
			if (!chart.available) {
				html += '<div class="alert alert-secondary small py-2 mb-3"><i class="fa fa-clock-o"></i> This visualization is coming soon and not yet available.</div>';
			} else {
				html += '<button type="button" class="btn btn-primary w-100" id="moreChartsConfirmBtn"><i class="fa fa-check"></i> Use This Visualization</button>';
			}
			html += '</div>';
		} else {
			html += '<div class="p-3 text-center text-muted d-flex flex-column align-items-center justify-content-center h-100">';
			html += '<i class="fa fa-hand-pointer-o fa-3x mb-3" style="opacity: 0.3;"></i>';
			html += '<p class="mb-0">Select a chart type to see details and preview</p></div>';
		}
		panel.innerHTML = html;

		var confirmBtn = document.getElementById('moreChartsConfirmBtn');
		if (confirmBtn) confirmBtn.addEventListener('click', function () { self.confirmMoreChart(); });

		// Highlight selected card in the grid
		var grid = document.getElementById('moreChartsGridPanel');
		if (grid) {
			grid.querySelectorAll('.chart-card').forEach(function (c) {
				c.classList.toggle('chart-card-selected', !!chart && c.getAttribute('data-chart-id') === chart.id);
			});
		}
	};

	self.showMoreCharts = function () {
		self.selectedMoreChart(null);
		var modal = document.getElementById('moreChartsModal');
		if (modal) {
			self._renderMoreChartsGrid();
			self._renderMoreChartsDetail();
			new bootstrap.Modal(modal).show();
		}
	};

	self.initChartTooltips = function (contextEl) {
		setTimeout(function () {
			var root = contextEl || document;
			root.querySelectorAll('.chart-type-btn[data-chart-id]').forEach(function (btn) {
				if (bootstrap.Tooltip.getInstance(btn)) return;
				var chartId = btn.getAttribute('data-chart-id');
				var html = self.getChartTooltip(chartId);
				if (html) {
					new bootstrap.Tooltip(btn, {
						title: html,
						html: true,
						sanitize: false,
						placement: 'bottom',
						trigger: 'hover',
						delay: { show: 300, hide: 100 },
						container: 'body'
					});
				}
			});
		}, 500);
	};

	self.selectMoreChart = function (chart) {
		if (!chart.available) return;
		self.selectedMoreChart(chart);
		self._renderMoreChartsDetail();
	};

	self.confirmMoreChart = function () {
		var chart = self.selectedMoreChart();
		if (!chart) return;
		if (chart.modifier) {
			chart.modifier();
		} else {
			self.setReportType(chart.id);
		}
		self.selectedMoreChart(null);
		var modal = bootstrap.Modal.getInstance(document.getElementById('moreChartsModal'));
		if (modal) modal.hide();
	};
	self.runQuery = function (useAi) {
		self.SelectedFields([]);
		self.resetQuery(false);
		self.usingAi(useAi);
		self.SaveReport(false);

		var fieldIds = _.filter(self.textQuery.queryItems, { type: 'Field' }).map(function (x) { return x.value });
		if (fieldIds.length == 0) fieldIds.push(0);
		ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetFieldsByIds",
				model: JSON.stringify({
					fieldIds: fieldIds.join(",")
				})
			}
		}).done(function (result) {
			if (result.d) result = result.d;

			self.ReportType(self.textQuery.getReportType());
			var filters = [];

			_.forEach(result, function (e) {
				if (self.ReportType() != 'List') {
					e.aggregateFunction = self.textQuery.getAggregate(e.fieldId);
				}
				e = self.setupField(e);

				var fltrs = self.textQuery.getFilters(e.fieldId);
				fltrs.forEach(f => {
					filters.push({
						FieldId: e.fieldId,
						Operator: f.operator || '',
						Value1: f.value || '',
						Value2: f.value2 || '',
					});
				});
			});

			self.SortByField(fieldIds[0]);
			self.SelectedFields(result);
			filters.forEach(f => self.FilterGroups()[0].AddFilter(f));

			self.queryPrompt = document.getElementById("query-input").innerText.trim();
			self.aiMessages.pop();
			self.aiMessages.push({ role: "assistant", content: "..." });
			
			ajaxcall({
				type: 'POST',
				url: options.runReportApiUrl,
				data: JSON.stringify({
					method: "/ReportApi/RunQueryAi",
					query: self.queryPrompt,
					fieldIds: fieldIds.join(","),
					reportJson: JSON.stringify(self.BuildReportData())
				})
			}).done(function (result) {
				if (result.d) result = result.d;
				if (result.success === false) {
					self.aiMessages.pop();
					self.aiMessages.push({ role: "assistant", content: "Could not process this correctly, please try again." });
					return;
				}

				options.reportSql = result.reportSql;
				options.reportConnect = result.connectKey;
				self.PopulateReport(result.report);

				if (useAi) {
					self.aiMessages.pop();
					var msg = result.aiMessage || "Report updated.";
					self.aiMessages.push({ role: "assistant", content: msg });
					self.aiHistory.push({ role: "assistant", content: msg });
				}
			});
		});
	};


	self.resetSearch = function () {
		self.SelectedFolder(null);
		self.designingHeader(false);
		self.designingFooter(false);
		self.searchReports('');
	}

	self.resetQuery = function (resetText = true, searchReportFlag = false) {
		if (resetText !== false) {
			if (searchReportFlag === true) self.resetSearch();
			self.textQuery.resetQuery(searchReportFlag);
		}
		var _prevReportData = self.ReportResult().ReportData();
		if (_prevReportData) {
			if (_prevReportData.CanExpandOption && ko.isComputed(_prevReportData.CanExpandOption)) {
				_prevReportData.CanExpandOption.dispose();
			}
			if (_prevReportData.Rows) {
				_.forEach(_prevReportData.Rows, function (row) {
					if (row.subReportsRan && ko.isComputed(row.subReportsRan)) {
						row.subReportsRan.dispose();
					}
					if (row.Items) {
						_.forEach(row.Items, function (r) {
							if (r.formattedVal && ko.isComputed(r.formattedVal)) {
								r.formattedVal.dispose();
								r.formattedVal = null;
							}
						});
					}
				});
			}
		}
		self.ReportResult().ReportData(null);
		self.ReportResult().HasError(false);
		self.ReportResult().ReportSql(null);
		self.ReportResult().SubTotals([]);
		self.clearReport();
	}

	self.openDesigner = function () {
		options.reportWizard.modal('show');
	}

	self.addFormulaFieldById = function (fieldId) {
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetFieldsByIds",
				model: JSON.stringify({ fieldIds: fieldId })
			}
		}).done(function (result) {
			if (result.d) result = result.d;
			var joinIds = self.joinIds();
			if (joinIds && joinIds.size > 0 && result[0].tableId && !joinIds.has(result[0].tableId)) {
				toastr.error(_.escape('Cannot use table as joins do not exist ' + result[0].tableName + ' > ' + result[0].fieldName));
				return;
			}
			self.formulaFields.push(self.setupField(result[0]));
		});
	};

	self.textQuery.searchFields.selectedOption.subscribe(function (newValue) {
		if (newValue) {
			ajaxcall({
				url: options.apiUrl,
				data: {
					method: "/ReportApi/GetFieldsByIds",
					model: JSON.stringify({
						fieldIds: newValue
					})
				}
			}).done(function (result) {
				if (result.d) result = result.d;
				var field = self.setupField(result[0]);
				if (self.isFormulaField()) {
					// Custom field mode: add to formulaFields instead of SelectedFields
					self.formulaFields.push(field);
				} else {
					if (_.find(self.SelectedFields(), function (x) { return x.fieldId == parseInt(newValue); })) return;
					const tableId = result[0].tableId;
					const joinIds = self.joinIds();
					const isJoinRequiredButMissing = joinIds && joinIds.size > 0 ? !joinIds.has(tableId) && tableId : false;
					if (isJoinRequiredButMissing) {
						toastr.error(`Cannot use table as joins do not exist ${result[0].tableName} > ${result[0].fieldName}`);
						return;
					}
					self.SelectedFields.push(field);
				}
				self.textQuery.searchFields.selectedOption(null);
			});
		}
	});

	self.textQuery.searchFunctions.selectedOption.subscribe(function (newValue) {
		self.selectedFunction(newValue);
	});

	self.columnDetails = ko.observableArray([]);

	self.useStoredProc.subscribe(function () {
		self.SelectedTable(null);
		self.SelectedProc(null);
		self.SelectedFields([]);
		self.clearReport();
	});

	self.adminMode.subscribe(function (newValue) {
		self.designingHeader(false);
		self.designingFooter(false);

		if (self.ReportMode() != "dashboard" && self.ReportMode() != "subreport" && !self.inInit) {
			self.loadFolders().done(function () {
				self.LoadAllSavedReports();
			});
		}

		if (newValue) {
			self._cansavereports = self.CanSaveReports();
			self.SaveReport(true);
			self.CanSaveReports(true);
		} else {
			self.CanSaveReports(self._cansavereports);
		}

		if (localStorage) localStorage.setItem('reportAdminMode', newValue);
	});

	self.manageAccess = manageAccess(options);
	self.manageFolderAccess = manageAccess(options);

	self.accessModalReport = ko.observable(null);
	self.accessModalFolder = ko.observable(null);
	self.accessModalTitle = ko.pureComputed(function () {
		var f = self.accessModalFolder();
		if (f) return f.FolderName || '';
		var r = self.accessModalReport();
		return r ? (r.reportName || '') : '';
	});
	self.openAccessModal = function (report) {
		self.accessModalFolder(null);
		self.accessModalReport(report);
		self.manageAccess.clientId(report.clientId || '');
		self.manageAccess.setupList(self.manageAccess.users, report.userId || '');
		self.manageAccess.setupList(self.manageAccess.userRoles, report.userRole || '');
		self.manageAccess.setupList(self.manageAccess.viewOnlyUsers, report.viewOnlyUserId || '');
		self.manageAccess.setupList(self.manageAccess.viewOnlyUserRoles, report.viewOnlyUserRole || '');
		self.manageAccess.setupList(self.manageAccess.deleteOnlyUsers, report.deleteOnlyUserId || '');
		self.manageAccess.setupList(self.manageAccess.deleteOnlyUserRoles, report.deleteOnlyUserRole || '');
		$('#manage-access-modal').modal('show');
	};

	self.openFolderAccessModal = function (folder) {
		if (!folder || !folder.Id) {
			toastr.error("Cannot change access on the Default folder");
			return;
		}
		self.accessModalReport(null);
		self.accessModalFolder(folder);
		self.manageAccess.clientId(folder.ClientId || '');
		self.manageAccess.setupList(self.manageAccess.users, folder.UserId || '');
		self.manageAccess.setupList(self.manageAccess.userRoles, folder.UserRoles || '');
		self.manageAccess.setupList(self.manageAccess.viewOnlyUsers, folder.ViewOnlyUserId || '');
		self.manageAccess.setupList(self.manageAccess.viewOnlyUserRoles, folder.ViewOnlyUserRoles || '');
		self.manageAccess.setupList(self.manageAccess.deleteOnlyUsers, folder.DeleteOnlyUserId || '');
		self.manageAccess.setupList(self.manageAccess.deleteOnlyUserRoles, folder.DeleteOnlyUserRoles || '');
		$('#manage-access-modal').modal('show');
	};
	var accessSaveError = function (x) {
		var r = x && x.responseJSON;
		toastr.error((r && (r.Message || r.message || r.result)) || 'Failed to save access changes');
	};
	self.saveFolderAccessModal = function (folder) {
		var folderToSave = {
			Id: folder.Id,
			FolderName: folder.FolderName,
			ShowAdminOnly: folder.ShowAdminOnly || false,
			ParentFolderId: folder.ParentFolderId || null,
			ClientId: self.manageAccess.clientId() || '',
			UserId: self.manageAccess.getAsList(self.manageAccess.users),
			ViewOnlyUserId: self.manageAccess.getAsList(self.manageAccess.viewOnlyUsers),
			DeleteOnlyUserId: self.manageAccess.getAsList(self.manageAccess.deleteOnlyUsers),
			UserRoles: self.manageAccess.getAsList(self.manageAccess.userRoles),
			ViewOnlyUserRoles: self.manageAccess.getAsList(self.manageAccess.viewOnlyUserRoles),
			DeleteOnlyUserRoles: self.manageAccess.getAsList(self.manageAccess.deleteOnlyUserRoles)
		};
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/SaveFolderAccess",
				model: JSON.stringify({
					folderId: folder.Id,
					accessJson: JSON.stringify({
						clientId: folderToSave.ClientId,
						userId: folderToSave.UserId,
						userRole: folderToSave.UserRoles,
						viewOnlyUserId: folderToSave.ViewOnlyUserId,
						viewOnlyUserRole: folderToSave.ViewOnlyUserRoles,
						deleteOnlyUserId: folderToSave.DeleteOnlyUserId,
						deleteOnlyUserRole: folderToSave.DeleteOnlyUserRoles
					}),
					adminMode: self.adminMode()
				})
			}
		}).done(function () {
			toastr.success('Access changes saved');
			_.extend(folder, _.pick(folderToSave, 'ClientId', 'UserId', 'UserRoles', 'ViewOnlyUserId', 'ViewOnlyUserRoles', 'DeleteOnlyUserId', 'DeleteOnlyUserRoles'));
			$('#manage-access-modal').modal('hide');
			self.loadFolders();
		}).fail(function (x) {
			// An older Api without SaveFolderAccess: admins save the way they did before
			if (x && x.status >= 500 && self.adminMode()) {
				return ajaxcall({
					url: options.apiUrl,
					data: { method: "/ReportApi/SaveFolderData", model: JSON.stringify({ folderData: JSON.stringify(folderToSave), adminMode: true }) }
				}).done(function () {
					toastr.success('Access changes saved');
					$('#manage-access-modal').modal('hide');
					self.loadFolders();
				}).fail(accessSaveError);
			}
			accessSaveError(x);
		});
	};
	self.saveAccessModal = function () {
		if (self.accessModalFolder()) return self.saveFolderAccessModal(self.accessModalFolder());
		var report = self.accessModalReport();
		if (!report) return;
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/SaveReportAccess",
				model: JSON.stringify({
					reportJson: JSON.stringify({
						Id: report.reportId,
						ClientId: self.manageAccess.clientId() || '',
						UserId: self.manageAccess.getAsList(self.manageAccess.users),
						ViewOnlyUserId: self.manageAccess.getAsList(self.manageAccess.viewOnlyUsers),
						DeleteOnlyUserId: self.manageAccess.getAsList(self.manageAccess.deleteOnlyUsers),
						UserRoles: self.manageAccess.getAsList(self.manageAccess.userRoles),
						ViewOnlyUserRoles: self.manageAccess.getAsList(self.manageAccess.viewOnlyUserRoles),
						DeleteOnlyUserRoles: self.manageAccess.getAsList(self.manageAccess.deleteOnlyUserRoles)
					}),
					adminMode: self.adminMode()
				})
			}
		}).done(function () {
			toastr.success('Access changes saved');
			// Reflect the change on the list item so admin badges update without a reload.
			report.clientId = self.manageAccess.clientId() || '';
			report.userId = self.manageAccess.getAsList(self.manageAccess.users);
			report.userRole = self.manageAccess.getAsList(self.manageAccess.userRoles);
			report.viewOnlyUserId = self.manageAccess.getAsList(self.manageAccess.viewOnlyUsers);
			report.viewOnlyUserRole = self.manageAccess.getAsList(self.manageAccess.viewOnlyUserRoles);
			report.deleteOnlyUserId = self.manageAccess.getAsList(self.manageAccess.deleteOnlyUsers);
			report.deleteOnlyUserRole = self.manageAccess.getAsList(self.manageAccess.deleteOnlyUserRoles);
			$('#manage-access-modal').modal('hide');
			self.LoadAllSavedReports(true);
		}).fail(accessSaveError);
	};

	self.pager.currentPage.subscribe(function () {
		if (self.isMatrix()) return; // the matrix isn't paged
		self.ExecuteReportQuery(self.currentSql(), self.currentConnectKey(), self.ReportSeries, true);
	});

	self.pager.pageSize.subscribe(function () {
		if (self.isMatrix()) return;
		self.ExecuteReportQuery(self.currentSql(), self.currentConnectKey(), self.ReportSeries, true);
	});

	self.startOverReport = function () {
		bootbox.confirm("Are you sure you want to start over? This will clear all fields, filters, and settings.", function (result) {
			if (result) {
				self.panels.openPanel('');
				self.clearReport();
				self.ReportResult().ReportData(null);
				self.ReportResult().HasError(false);
				self.ReportResult().ReportSql(null);
				self.ReportResult().SubTotals([]);
				self.SaveReport(false);
				self.clearAiChat(true);
				self.clearAiAssistant();
				self.activeDesignRunning = false;
				if (self.usingAi()) {
					self.activeDesign(true);
					self.ReportMode("design");
				} else {
					self.activeDesign(false);
					self.ReportMode("generate");
				}
				self.manageAccess.applyDefaultSettings();
			}
		});
	};

	self.createNewReport = function () {
		self.panels.openPanel('');
		self.clearReport();
		self.resetQuery(false);
		self.reportRan(false);
		self.ReportMode("generate");
		self.setupDirtyCheck();
		self.manageAccess.applyDefaultSettings();
	};

	self.createNewReportAi = function () {
		self.panels.openPanel('');
		self.clearReport();
		self.activeDesign(true);
		self.ReportMode("design");
		self.clearAiChat(true);
		self.activeDesignRunning = false;		
		self.manageAccess.applyDefaultSettings();
	}

	self.editReportAi = function () {
		self.panels.openPanel('');
		self.activeDesign(true);
		self.clearAiChat(true);
	}

	self.ReportType.subscribe(function (newvalue) {
		if (self._suppressReportChanged) return;
		if (newvalue == 'List' || newvalue == 'Treemap' || self.dontGroupCustom()) {
			self.AggregateReport(false);
		}
		else {
			self.AggregateReport(true);
		}
		if (self.chartTypes.indexOf(newvalue) < 0) {
			self.DrawChart();
		}		
	});

	self.dontGroupCustom.subscribe(function (newValue) {
		if (self._suppressReportChanged) return;
		self.AggregateReport(!newValue);
	});

	self.SelectFieldToInsert = ko.observable();
	self.SelectFieldToInsert.subscribe(function (newValue) {
		if (!newValue) return;
		const placeholder = `{{${newValue.selectedFieldName()}}}`;
		if (self.reportHtml.editor) {
			self.reportHtml.editor.summernote('pasteHTML', placeholder);
		}
		setTimeout(function () { self.SelectFieldToInsert(null); }, 0);
	});

	self.insertSubReportPlaceholder = function (item) {
		if (!self.reportHtml.editor) return;
		var placeholder = `<div class="subreport-placeholder" data-subreport-id="${item.reportId}" data-field-id="${item.fieldId}" style="border: 1px dashed #999; padding: 10px; margin: 5px 0; background: #f9f9f9;">{{subreport:${item.name}}}</div><p><br/></p>`;
		self.reportHtml.editor.summernote('pasteHTML', placeholder);
	};

	self.hasHtmlSubReportPlaceholders = ko.computed(function () {
		var html = self.reportHtml ? self.reportHtml() : '';
		if (!html) return false;
		return html.indexOf('{{subreport:') >= 0 || html.indexOf('%7B%7Bsubreport:') >= 0;
	});

	self.insertFieldTableTransposed = function () {
		if (!self.reportHtml.editor) return;

		const rows = self.SelectedFields().map(f =>
			`<tr data-field="${f.selectedFieldName()}">
            <td><b>${f.selectedFieldName()}</b></td>
            <td>{{${f.selectedFieldName()}}}</td>
        </tr>`
		);
		const table = `<table class="table table-bordered table-sm html-report-table html-report-table-transposed">${rows.join('')}</table>`;
		self.reportHtml.editor.summernote('pasteHTML', table);
	};

	self.insertFieldTableStandard = function () {
		if (!self.reportHtml.editor) return;

		const headers = self.SelectedFields().map(f =>
			`<th data-field="${f.selectedFieldName()}">${f.selectedFieldName()}</th>`
		).join('');
		const values = self.SelectedFields().map(f =>
			`<td data-field="${f.selectedFieldName()}">{{${f.selectedFieldName()}}}</td>`
		).join('');
		const table = `
        <table class="table table-bordered table-sm html-report-table html-report-table-standard">
            <thead><tr>${headers}</tr></thead>
            <tbody><tr>${values}</tr></tbody>
        </table>`;
		self.reportHtml.editor.summernote('pasteHTML', table);
	};

	self.hasOuterGroupFields = ko.computed(function () {
		return self.SelectedFields().some(function (f) {
			return (f.outerGroup && f.outerGroup()) || (f.selectedAggregate && f.selectedAggregate() === 'Outer Group');
		});
	});

	self.insertGroupedTable = function () {
		if (!self.reportHtml.editor) return;

		var outerFields = self.SelectedFields().filter(function (f) {
			return (f.outerGroup && f.outerGroup()) || (f.selectedAggregate && f.selectedAggregate() === 'Outer Group');
		});
		var innerFields = self.SelectedFields().filter(function (f) {
			return !((f.outerGroup && f.outerGroup()) || (f.selectedAggregate && f.selectedAggregate() === 'Outer Group'));
		});

		if (outerFields.length === 0 || innerFields.length === 0) return;

		var colSpan = innerFields.length;
		var groupHeaderRows = outerFields.map(function (f) {
			return '<tr class="html-report-group-header"><td colspan="' + colSpan + '"><strong>{{'+ f.selectedFieldName() + '}}</strong></td></tr>';
		}).join('\n            ');

		var headers = innerFields.map(function (f) {
			return '<th data-field="' + f.selectedFieldName() + '">' + f.selectedFieldName() + '</th>';
		}).join('');
		var values = innerFields.map(function (f) {
			return '<td data-field="' + f.selectedFieldName() + '">{{'+ f.selectedFieldName() + '}}</td>';
		}).join('');

		var table = '\n' +
			'<table class="table table-bordered table-sm html-report-table html-report-table-grouped">\n' +
			'  <thead><tr>' + headers + '</tr></thead>\n' +
			'  <tbody>\n' +
			'    ' + groupHeaderRows + '\n' +
			'    <tr>' + values + '</tr>\n' +
			'  </tbody>\n' +
			'</table>';

		self.reportHtml.editor.summernote('pasteHTML', table);
	};

	self.insertHeaderBreak = function () {
		if (self.reportHtml.editor) {
			self.reportHtml.editor.summernote('pasteHTML', `<br/>{{headerbreak}}`);
		}
	};

	self.insertFooterBreak = function () {
		if (self.reportHtml.editor) {
			self.reportHtml.editor.summernote('pasteHTML', `<br/>{{footerbreak}}`);
		}
	};


	self.subReports = ko.observableArray([]);
	self.selectedSubReport = ko.observable(null);
	self.editingSubReportParentId = ko.observable(null);
	self.editingSubReportParentName = ko.observable('');

	self.selectedSubReport.subscribe(function (newVal) {
		if (newVal) {
			if (!self.subReports().some(r => r.fieldId === newVal.fieldId && r.reportId === newVal.reportId)) {
				var report = self.SavedReports().find(r => r.reportId === newVal.reportId);
				newVal.isSubReportOnly = ko.observable(report ? (report.isSubReportOnly ? report.isSubReportOnly() : false) : false);
				newVal.hideTitle = ko.observable(false);
				newVal.hidePager = ko.observable(false);
				self.subReports.push(newVal);
			} else {
				toastr.error('Sub Report was already added');
			}
			self.selectedSubReport(null);
		}
	});

	self.removeSubReport = function (item) {
		self.subReports.remove(item);
	};

	self.toggleSubReportOnly = function (item) {
		var newVal = item.isSubReportOnly();
		ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/UpdateSubReportOnly",
				model: JSON.stringify({
					reportId: item.reportId,
					isSubReportOnly: newVal
				})
			}
		}).done(function () {
			var report = _.find(self.SavedReports(), { reportId: item.reportId });
			if (report && report.isSubReportOnly) {
				report.isSubReportOnly(newVal);
			}
			toastr.success(newVal ? 'Report marked as sub report only' : 'Report is now a regular report');
		});
	};

	self._navigatingToSubReport = false;
	self._silentSaveParent = function () {
		return ajaxcall({
			url: options.runReportApiUrl,
			type: "POST",
			data: JSON.stringify({
				method: "/ReportApi/RunReport",
				SaveReport: true,
				ReportJson: JSON.stringify(self.BuildReportData()),
				adminMode: self.adminMode(),
				userIdForFilter: self.userIdForFilter,
				SubTotalMode: false
			}),
			noBlocking: true
		});
	};

	self._editingSubReportPreviousMode = null;
	self._editingSubReportLoading = ko.observable(false);
	self.editSubReport = function (item) {
		var parentId = self.ReportID();
		var parentName = self.ReportName();
		// Validate parent report has been named/saved before allowing sub report edit
		if (!parentName || !parentName.trim()) {
			toastr.error("Please enter a Report Name and save the parent report before editing a sub report");
			return;
		}
		// Detect if we're in designer (modal visible) vs ran/executed view
		var wasInDesigner = options.reportWizard && options.reportWizard.hasClass('show');
		self._editingSubReportPreviousMode = wasInDesigner ? 'generate' : 'execute';

		// Build save data NOW before we modify the VM state
		var saveData = JSON.stringify(self.BuildReportData());

		// Set editing state immediately so banner shows right away
		self.editingSubReportParentId(parentId);
		self.editingSubReportParentName(parentName);
		self._editingSubReportLoading(true);

		// Ensure modal is open for the sub report editor
		if (!wasInDesigner && options.reportWizard) {
			options.reportWizard.modal('show');
		}

		// Fire save in background — don't wait for it
		ajaxcall({
			url: options.runReportApiUrl,
			type: "POST",
			data: JSON.stringify({
				method: "/ReportApi/RunReport",
				SaveReport: true,
				ReportJson: saveData,
				adminMode: self.adminMode(),
				userIdForFilter: self.userIdForFilter,
				SubTotalMode: false
			}),
			noBlocking: true
		});

		// Load sub report immediately — don't wait for save
		self.LoadReport(item.reportId, false, '', true, undefined, true).done(function () {
			self._editingSubReportLoading(false);
			self.editingSubReportParentId(parentId);
			self.editingSubReportParentName(parentName);
			self.SaveReport(true);
			self.ReportMode("generate");
		});
	};

	self.returnToParentReport = function () {
		var parentId = self.editingSubReportParentId();
		var previousMode = self._editingSubReportPreviousMode || 'generate';
		self.editingSubReportParentId(null);
		self.editingSubReportParentName('');
		self._editingSubReportPreviousMode = null;
		if (parentId) {
			if (previousMode == 'execute') {
				// Came from pencil icon on running report — close modal and re-run parent
				options.reportWizard.modal('hide');
				self.LoadReport(parentId, false, '', true).done(function () {
					self.SaveReport(false);
					self.ReportMode('execute');
					self.activeDesign(false);
					self.RunReport(false, true);
				});
			} else {
				// Came from Edit button in designer — stay in editor modal
				self.LoadReport(parentId, false, '', true, undefined, true).done(function () {
					self.SaveReport(true);
					self.ReportMode("generate");
					if (options.reportWizard) options.reportWizard.modal('show');
				});
			}
		}
	};

	self._suppressReportChanged = false;
	self.subReports.subscribe(function (list) {
		self._suppressReportChanged = true;
		if (list.length > 0) {
			self.DefaultPageSize(1);
			self.changePageSize(true);
			self.pager.pageSizeOptions([1]);
		} else {
			self.DefaultPageSize(30);
			self.changePageSize(false);
			self.pager.pageSizeOptions([1, 10, 30, 50, 100, 150, 200, 500, 1000]);
		}
		setTimeout(function () { self._suppressReportChanged = false; }, 100);
	});

	self.linkedReportFields = ko.computed(function () {
		return self.SelectedFields()
			.filter(field =>
				field.linkField &&
				field.linkField() &&
				field.linkFieldItem &&
				field.linkFieldItem.LinksToReport &&
				field.linkFieldItem.LinksToReport()
			)
			.map(field => {
				const reportId = field.linkFieldItem.LinkedToReportId();
				const report = self.SavedReports().find(r => r.reportId === reportId);

				return {
					fieldId: field.fieldId,
					reportId: reportId,
					name: `${field.fieldName} > ${report ? report.reportName : ''}`,
					uiId: field.uiId
				};
			});
	});

	self.linkedReportFields.subscribe(function (newList) {
		const validKeys = newList.map(r => `${r.fieldId}_${r.reportId}`);
		self.subReports.remove(r => !validKeys.includes(`${r.fieldId || 0}_${r.reportId}`));
	});

	self.hasSubReports = ko.computed(function () {
		return self.linkedReportFields().length > 0 || self.subReports().length > 0;
	});
	self.selectedLinkedField = ko.observable();

	self.getReportHtml = function () {
		var html = self.reportHtml() || '';
		if (typeof stripTableResizeArtifacts === 'function') {
			html = stripTableResizeArtifacts(html);
		}
		return html;
	};

	self.setReportType = function (reportType) {
		self.ReportType(reportType);
		self.reportChanged();
	};

	self.cancelCreateReport = function () {
		bootbox.confirm("Are you sure you would like to cancel editing this Report?", function (r) {
			if (r) {
				options.reportWizard.modal('hide');

				if (self.ReportMode() == 'dashboard') {
					//report.SaveReport(false);
					return;
				}
				self.discardReport();
			}
		});
	};

	self._discards = 0;
	self.discardReport = function () {
		self._discards++;
		clearTimeout(self._reportChangedTimer);
		self._reportChangedTimer = null;
		self.activeDesignRunning = false;
		self.isDirty(false);
		self.ReportMode("start");
		self.clearReport();
	};

	self.setupActiveDesignCheck = function () {
		setTimeout(function () {
			$(".designer-auto-update").on(
				"change",
				"input, select, .form-select, .form-control, .btn, .list-group-item",
				function (e) {
					if ($(e.target).closest('.subreport-inline-container, [data-bind*="subreport-content"]').length) return; if ($(e.target).closest('.dr-format-tab, .dr-format-panel').length) return;
					self.reportChanged();
				}
			);
		}, 250);
	};

	self.destroyActiveDesignCheck = function () {
		$(".designer-auto-update").off(
			"change",
			"input, select, .form-select, .form-control, .btn, .list-group-item"
		);
	};

	self.setupDirtyCheck = function () {
		if (options.reportWizard == null) return;
		options.reportWizard.on(
			"change",
			"input, select, .form-select, .form-control, .btn, .list-group-item",
			function (e) {
				if (options.reportMode === "dashboard") {
					var activeId = options.reportWizard.data('report-id');
					if (activeId != null && activeId != (self.ReportID() || 0)) return;
				}
				if ($(e.target).closest('.subreport-inline-container, [data-bind*="subreport-content"]').length) return; if ($(e.target).closest('.dr-format-tab, .dr-format-panel').length) return;
				self.reportChanged();
			}
		);
	};

	self.destroyDirtyCheck = function () {
		if (options.reportWizard) {
			options.reportWizard.off(
				"change",
				"input, select, .form-select, .form-control, .btn, .list-group-item"
			);
		}		
	};

	self.setupSettingsDirtyCheck = function () {
		var setingsTabs = $('#chartTab-' + self.ReportID() + ', #kpiTab-' + self.ReportID());

		setingsTabs 
			.off("change click", "input, select, .form-select, .form-control, .btn, .list-group-item")
			.on("change click", "input, select, .form-select, .form-control, .btn, .list-group-item", function () {
				self.reportChanged();
			});
	}

	self.onModalCloseClicked = function () {
		if (options.reportWizard == null) return;
		var wasActiveDesign = self.activeDesign();
		var viewing = self.ReportMode() == 'execute' || self.ReportMode() == 'design';
		if (self.ReportMode() != 'dashboard' && (!viewing || !self.ReportID())) {
			if (!self.isDirty()) {
				if (viewing) self.discardReport();
			} else {
				bootbox.confirm("You have unsaved changes. Do you want to discard them?", function (result) {
					if (result) {
						self.discardReport();
					} else {
						self.activeDesign(wasActiveDesign);
						options.reportWizard.modal('show');
					}
				});
			}
		}
	};
	self.FlyFilters = ko.observableArray([]); 

	self.setFlyFilters = function () {
		var flyfilters = [];

		// And/Or before each filter and brackets around groups, so the filter bar reads like the designer
		var addFly = function (x, andOr, depth) {
			x.flyAndOr = x.flyAndOr || ko.observable('');
			x.flyOpen = x.flyOpen || ko.observable('');
			x.flyClose = x.flyClose || ko.observable('');
			x.flyDepth = x.flyDepth || ko.observable(0);
			x.flyDepth(depth || 0);
			x.flyAndOr(flyfilters.length ? (andOr || 'And') : '');
			x.flyOpen('');
			x.flyClose('');
			flyfilters.push(x);
		};
		var collect = function (groups, depth) {
			_.forEach(groups, function (g) {
				var start = flyfilters.length;
				_.forEach(g.Filters(), function (x) {
					// first filter shown from a group is joined by the group's And/Or
					if (x.Field()?.filterOnFly()) addFly(x, ko.unwrap(depth > 0 && flyfilters.length == start ? g.AndOr : x.AndOr), depth);
				});
				collect(g.FilterGroups(), depth + 1);
				if (depth > 0 && flyfilters.length > start) {
					flyfilters[start].flyOpen(flyfilters[start].flyOpen() + '(');
					var last = flyfilters[flyfilters.length - 1];
					last.flyClose(last.flyClose() + ')');
				}
			});
		};
		collect(self.FilterGroups(), 0);

		if (self.useStoredProc()) {
			_.forEach(self.Parameters(), function (p) {
				if (p.filterOnFly && p.filterOnFly()) addFly(p, 'And');
			});
		}
		self.FlyFilters(flyfilters);
		_.forEach(flyfilters, function (f) {
			var fld = typeof f.Field === 'function' ? f.Field() : f.Field;
			if (fld) attachFilterLookup(options, fld, f);
		});
	}

	self.buildFilterDetailsText = function (filterGroups, isNested) {
		if (!filterGroups || filterGroups.length === 0) return '';

		var groupTexts = []; // each entry: { andOr: string, text: string }
		_.forEach(filterGroups, function (group) {
			var parts = []; // each entry: { andOr: string, text: string }
			_.forEach(group.Filters(), function (f) {
				if (!f.Field() || !f.Apply()) return;

				var operator = f.Operator();
				// Skip filters with no meaningful operator
				if (!operator || operator === 'none' || operator === 'all' || operator === 'no filter') return;

				var field = f.Field();
				var fieldName = field.fieldLabel ? (ko.unwrap(field.fieldLabel) || field.fieldName) : field.fieldName;
				var tableName = field.tableName || '';
				var displayName = tableName ? (tableName + ' > ' + fieldName) : fieldName;
				var value = '';

				// Handle different operator types
				if (['is blank', 'is not blank', 'is null', 'is not null'].indexOf(operator) !== -1) {
					value = '';
				} else if (operator === 'range') {
					var rangeVal = f.Value() || '';
					value = '"' + rangeVal + '"';
					if ((rangeVal.indexOf('Today +') >= 0 || rangeVal.indexOf('Today -') >= 0) && f.Value2()) {
						value += ' ' + f.Value2() + ' days';
					}
				} else if (operator === 'between') {
					value = '"' + (f.Value() || '') + '" and "' + (f.Value2() || '') + '"';
				} else if (operator === 'in' || operator === 'not in') {
					// For foreign key / lookup fields, resolve IDs to display text
					if (field.hasForeignKey && f.LookupList().length > 0) {
						var selectedIds = f.ValueIn();
						var lookupMap = {};
						_.forEach(f.LookupList(), function (item) {
							lookupMap[String(item.id)] = item.text;
						});
						var displayValues = _.map(selectedIds, function (id) {
							return lookupMap[String(id)] || id;
						});
						value = '"' + displayValues.join('", "') + '"';
					} else {
						value = '"' + f.ValueIn().join('", "') + '"';
					}
				} else if (operator === '=') {
					// For foreign key fields with lookup, resolve the ID to text
					if (field.hasForeignKey && f.LookupList().length > 0) {
						var match = _.find(f.LookupList(), function (item) { return String(item.id) === String(f.Value()); });
						value = '"' + (match ? match.text : (f.Value() || '')) + '"';
					} else {
						value = '"' + (f.Value() || '') + '"';
					}
				} else {
					value = '"' + (f.Value() || '') + '"';
				}

				// Build readable operator
				var readableOp = operator;
				switch (operator) {
					case '=': readableOp = 'is'; break;
					case 'not equal': readableOp = 'is not'; break;
					case '>': readableOp = 'is greater than'; break;
					case '<': readableOp = 'is less than'; break;
					case '>=': readableOp = 'is greater than or equal to'; break;
					case '<=': readableOp = 'is less than or equal to'; break;
					case 'in': readableOp = 'is in'; break;
					case 'not in': readableOp = 'is not in'; break;
					case 'contains': readableOp = 'contains'; break;
					case 'not contain': readableOp = 'does not contain'; break;
					case 'starts with': readableOp = 'starts with'; break;
					case 'ends with': readableOp = 'ends with'; break;
					case 'is blank': readableOp = 'is blank'; break;
					case 'is not blank': readableOp = 'is not blank'; break;
					case 'is null': readableOp = 'is empty'; break;
					case 'is not null': readableOp = 'is not empty'; break;
					case 'between': readableOp = 'is between'; break;
					case 'range': readableOp = 'range is'; break;
				}

				var filterText = '<strong>' + displayName + '</strong> ' + readableOp;
				if (value) filterText += ' ' + value;
				parts.push({ andOr: f.AndOr() || 'And', text: filterText });
			});

			// Process nested filter groups - each sub-group carries its own AndOr
			_.forEach(group.FilterGroups(), function (subGroup) {
				var subText = self.buildFilterDetailsText([subGroup], true);
				if (subText) parts.push({ andOr: subGroup.AndOr() || 'And', text: subText });
			});

			if (parts.length > 0) {
				var groupText = parts[0].text;
				for (var p = 1; p < parts.length; p++) {
					var logic = ' <span class="filter-detail-logic">' + parts[p].andOr.toUpperCase() + '</span> ';
					groupText += logic + parts[p].text;
				}
				if (isNested) {
					groupText = '( ' + groupText + ' )';
				}
				groupTexts.push({ andOr: group.AndOr() || 'And', text: groupText });
			}
		});

		if (groupTexts.length === 0) return '';
		var result = groupTexts[0].text;
		for (var g = 1; g < groupTexts.length; g++) {
			var logic = ' <span class="filter-detail-logic">' + groupTexts[g].andOr.toUpperCase() + '</span> ';
			result += logic + groupTexts[g].text;
		}
		return result;
	};

	self.filterDetailsSummary = ko.computed(function () {
		if (!self.ShowFilterDetails()) return '';
		return self.buildFilterDetailsText(self.FilterGroups(), false);
	});

	self.buildFilterDetailsPlainText = function (filterGroups, isNested) {
		// Plain text version for exports (no HTML tags)
		var html = self.buildFilterDetailsText(filterGroups, isNested);
		if (!html) return '';
		// Strip HTML tags to get plain text
		var temp = document.createElement('div');
		temp.innerHTML = html;
		return temp.textContent || temp.innerText || '';
	};

	self.enabledFields = ko.computed(function () {
		return _.filter(self.SelectedFields(), function (x) { return !x.disabled(); });
	});
	self.FilteredFields = ko.computed(function () {
		return ko.utils.arrayFilter(self.SelectedFields(), function (item) {
			return item.fieldId !== undefined && item.fieldId !== null && item.fieldId != 0 &&
				item.tableId !== undefined && item.tableId !== null && item.tableId != 0;
		});
	});
	self.scheduleBuilder = new scheduleBuilder(self.userIdForSchedule, self.isPrintPage() ? false : options.getTimeZonesUrl, self.appSettings, options.apiUrl, options.previewEmailListUrl);

	self.ManageFolder = {
		FolderName: ko.observable(),
		ShowAdminOnly: ko.observable(false),
		IsNew: ko.observable(false),
		ParentFolderId: ko.observable(null),
		ParentFolderName: ko.observable(''),
		newFolder: function () {
			self.ManageFolder.IsNew(true);
			self.ManageFolder.FolderName("");
			self.ManageFolder.ShowAdminOnly(false);
			var parent = self.SelectedFolder();
			self.ManageFolder.ParentFolderId(parent && parent.Id ? parent.Id : null);
			self.ManageFolder.ParentFolderName(parent && parent.Id ? parent.FolderName : '');
			self.clearManageFolderAccess();
			$("#folderModal").modal("show");
		},
		addSubFolder: function (folder) {
			var parent = (folder && typeof folder.Id !== 'undefined' && typeof folder.FolderName === 'string')
				? folder
				: self.SelectedFolder();
			if (!parent) return;
			if (!parent.Id) {
				toastr.error("Cannot add a sub folder to the Default folder");
				return;
			}
			self.ManageFolder.IsNew(true);
			self.ManageFolder.FolderName("");
			self.ManageFolder.ShowAdminOnly(false);
			self.ManageFolder.ParentFolderId(parent.Id);           // ← set parent
			self.ManageFolder.ParentFolderName(parent.FolderName); // ← for display
			self.clearManageFolderAccess();
			$("#folderModal").modal("show");
		},
		editFolder: function (skipShow) {
			if (self.SelectedFolder() == null) {
				toastr.error("Please choose a folder first");
				return;
			}
			if (self.SelectedFolder().Id == 0) {
				toastr.error("Cannot edit Default folder");
				return;
			}
			self.ManageFolder.IsNew(false);
			self.ManageFolder.FolderName(self.SelectedFolder().FolderName);
			self.ManageFolder.ShowAdminOnly(self.SelectedFolder().ShowAdminOnly || false);
			self.ManageFolder.ParentFolderId(self.SelectedFolder().ParentFolderId || null);  // ← add
			if (self.SelectedFolder().ParentFolderId) {
				var parentFolder = _.find(self.allFolders || [], function (x) {
					return x.Id == self.SelectedFolder().ParentFolderId;
				});
				self.ManageFolder.ParentFolderName(parentFolder ? parentFolder.FolderName : '');
			} else {
				self.ManageFolder.ParentFolderName('');
			}
			var fldr = self.SelectedFolder();
			self.manageFolderAccess.clientId(fldr.ClientId);
			self.manageFolderAccess.setupList(self.manageFolderAccess.users, fldr.UserId || '');
			self.manageFolderAccess.setupList(self.manageFolderAccess.userRoles, fldr.UserRoles || '');
			self.manageFolderAccess.setupList(self.manageFolderAccess.viewOnlyUserRoles, fldr.ViewOnlyUserRoles || '');
			self.manageFolderAccess.setupList(self.manageFolderAccess.viewOnlyUsers, fldr.ViewOnlyUserId || '');
			self.manageFolderAccess.setupList(self.manageFolderAccess.deleteOnlyUserRoles, fldr.DeleteOnlyUserRoles || '');
			self.manageFolderAccess.setupList(self.manageFolderAccess.deleteOnlyUsers, fldr.DeleteOnlyUserId || '');
			if (skipShow !== true) $("#folderModal").modal("show");
		},
		saveFolder: function () {
			if (self.ManageFolder.FolderName() == "") {
				toastr.error("Please enter a Folder Name");
				return;
			}

			var id = self.ManageFolder.IsNew() ? 0 : self.SelectedFolder().Id;
			var parentId = self.ManageFolder.ParentFolderId() || null;
			if (_.filter(self.allFolders || [], function (x) {
					return x.FolderName.toLowerCase() == self.ManageFolder.FolderName().toLowerCase()
						&& (x.ParentFolderId || null) == parentId
						&& (id == 0 || (id != 0 && x.Id != id));
				}).length != 0) {
				toastr.error("Folder name is already in use in this folder, please choose a different Folder Name");
				return false;
			}

			var folderToSave = {
				Id: id,
				FolderName: self.ManageFolder.FolderName(),
				ShowAdminOnly: self.ManageFolder.ShowAdminOnly(),
				ParentFolderId: self.ManageFolder.ParentFolderId() || null,
				UserId: self.manageFolderAccess.getAsList(self.manageFolderAccess.users),
				ViewOnlyUserId: self.manageFolderAccess.getAsList(self.manageFolderAccess.viewOnlyUsers),
				DeleteOnlyUserId: self.manageFolderAccess.getAsList(self.manageFolderAccess.deleteOnlyUsers),
				UserRoles: self.manageFolderAccess.getAsList(self.manageFolderAccess.userRoles),
				ViewOnlyUserRoles: self.manageFolderAccess.getAsList(self.manageFolderAccess.viewOnlyUserRoles),
				DeleteOnlyUserRoles: self.manageFolderAccess.getAsList(self.manageFolderAccess.deleteOnlyUserRoles),
				ClientId: self.manageFolderAccess.clientId(),
			};

			ajaxcall({
				url: options.apiUrl,
				data: {
					method: "/ReportApi/SaveFolderData",
					model: JSON.stringify({
						folderData: JSON.stringify(folderToSave),
						adminMode: self.adminMode()
					})
				}
			}).done(function (result) {
				if (result.d) { result = result.d; }
				if (result.result) { result = result.result; }
				if (self.ManageFolder.IsNew()) {
					self.loadFolders(folderToSave.ParentFolderId || undefined).done(function () {
						toastr.success(folderToSave.FolderName + " added");
					});
				} else {
					var existing = _.find(self.allFolders || [], function (x) {
						return x.Id == id;
					});
					if (existing) {
						existing.FolderName = folderToSave.FolderName;
						existing.ShowAdminOnly = folderToSave.ShowAdminOnly;
						existing.ClientId = folderToSave.ClientId;
						existing.UserId = folderToSave.UserId;
						existing.UserRoles = folderToSave.UserRoles;
						existing.ViewOnlyUserId = folderToSave.ViewOnlyUserId;
						existing.ViewOnlyUserRoles = folderToSave.ViewOnlyUserRoles;
						existing.DeleteOnlyUserId = folderToSave.DeleteOnlyUserId;
						existing.DeleteOnlyUserRoles = folderToSave.DeleteOnlyUserRoles;
					}

					self.loadFolders().done(function () {
						var updated = _.find(self.allFolders || [], function (x) {
							return x.Id == id;
						});
						if (updated) self.SelectedFolder(updated);
						toastr.success(folderToSave.FolderName + " updated");
					});
				}
				$("#folderModal").modal("hide");
			});
		},
		deleteFolder: function () {
			if (self.SelectedFolder() == null) {
				toastr.error("Please choose a folder first");
				return;
			}
			if (self.SelectedFolder().Id == 0) {
				toastr.error("Cannot delete Default folder");
				return;
			}

			var folder = self.SelectedFolder();
			// Breadcrumb trail build karo
			var trail = [];
			var current = folder;
			var folderMap = {};
			_.each(self.allFolders || [], function (f) { folderMap[f.Id] = f; });
			while (current) {
				trail.unshift(current.FolderName);
				current = current.ParentFolderId ? folderMap[current.ParentFolderId] : null;
			}
			var breadcrumb = trail.join(' › ');
			// Sub-folder + report counts
			function countDescendants(f) {
				var subFolderCount = 0;
				var stack = [f];
				while (stack.length > 0) {
					var node = stack.pop();
					var children = node.children ? node.children() : [];
					subFolderCount += children.length;
					_.each(children, function (c) { stack.push(c); });
				}
				return subFolderCount;
			}
			var subFolderCount = countDescendants(folder);
			var reportCount = _.filter(self.SavedReports(), function (r) {
				// count reports in this folder and all descendant folders
				var allDescendantIds = [folder.Id];
				var stack = [folder];
				while (stack.length > 0) {
					var node = stack.pop();
					var children = node.children ? node.children() : [];
					_.each(children, function (c) {
						allDescendantIds.push(c.Id);
						stack.push(c);
					});
				}
				return allDescendantIds.indexOf(r.folderId) >= 0;
			}).length;
			// Warning message 
			var msg = '<div style="font-size: 14px;">';
			msg += '<p><strong>Folder:</strong> <span class="text-muted">' + breadcrumb + '</span></p>';
			msg += '<hr/>';
			msg += '<p class="text-secondary"><strong>⚠️ This action cannot be undone. The following will be permanently deleted:</strong></p>';
			msg += '<ul>';
			msg += '<li>This folder</li>';
			if (subFolderCount > 0) {
				msg += '<li><strong>' + subFolderCount + '</strong> sub-folder' + (subFolderCount > 1 ? 's' : '') + ' inside this folder</li>';
			}
			if (reportCount > 0) {
				msg += '<li><strong>' + reportCount + '</strong> report' + (reportCount > 1 ? 's' : '') + ' in this folder</li>';
			}
			if (subFolderCount === 0 && reportCount === 0) {
				msg += '<li>No sub-folders or reports (folder is empty)</li>';
			}
			msg += '</ul>';
			msg += '</div>';
			bootbox.confirm({
				title: '<i class="fa fa-trash"></i> Delete Folder',
				message: msg,
				buttons: {
					confirm: {
						label: 'Yes, Delete',
						className: 'btn-primary'
					},
					cancel: {
						label: 'Cancel',
						className: 'btn-secondary'
					}
				},
				callback: function (r) {
					if (r) {
						var deletedId = folder.Id;
						var parentId = folder.ParentFolderId || null;

						ajaxcall({
							url: options.apiUrl,
							data: {
								method: "/ReportApi/DeleteFolder",
								model: JSON.stringify({
									folderId: deletedId,
									adminMode: self.adminMode()
								})
							}
						}).done(function () {
							self.SelectedFolder(null);
							self.loadFolders().done(function () {
								if (parentId) {
									var parent = _.find(self.allFolders || [], function (x) {
										return x.Id == parentId;
									});
									if (parent) self.SelectedFolder(parent);
								}
							});
							toastr.success(folder.FolderName + ' deleted successfully');
						});
					}
				}
			});
		}
	};
	self.ManageJsonFile = {
		file: ko.observable(null),
		fileName: ko.observable(''),
		triggerFileInput: function () {
			$('#fileInputJson').click();
		},
		handleFileSelect: function (data, event) {
			var selectedFile = event.target.files[0];
			if (selectedFile && (selectedFile.type === "application/json" || selectedFile.name.endsWith('.json'))) {
				self.ManageJsonFile.file(selectedFile);
				self.ManageJsonFile.fileName(selectedFile.name);
			} else {
				self.ManageJsonFile.file(null);
				self.ManageJsonFile.fileName('');
				toastr.error('Only JSON files are allowed.');
			}
		},
		uploadFile: function () {
			var file = self.ManageJsonFile.file();
			if (!file) {
				toastr.error('No JSON file selected for upload.');
				return;
			}

			var reader = new FileReader();
			reader.onload = function (event) {
				try {
					const parsed = JSON.parse(event.target.result);
					const reports = Array.isArray(parsed) ? parsed : [parsed];

					if (!reports || reports.length === 0) {
						toastr.error("No valid reports found in the uploaded file.");
						return;
					}

					let useSelectedFolder = false;
					function askFolderChoice() {
						return new Promise(resolve => {
							if (self.SelectedFolder()) {
								bootbox.dialog({
									title: "Select Import Location",
									message: "A folder is currently selected. Where would you like to import the reports?",
									buttons: {
										current: {
											label: "Current Folder",
											className: "btn-primary",
											callback: () => resolve(true)
										},
										filefolders: {
											label: "Use Folders From Import File",
											className: "btn-secondary",
											callback: () => resolve(false)
										}
									}
								});
							} else {
								resolve(false);
							}
						});
					}

					function handleOverwriteConfirmation(reportName, callback) {
						bootbox.dialog({
							title: "Confirm Action",
							onEscape: function () { callback('cancel'); },
							message: `A report with the name "${reportName}" already exists. What would you like to do?`,
							buttons: {
								cancel: {
									label: 'Skip',
									className: 'btn-secondary',
									callback: function () { callback('cancel'); }
								},
								duplicate: {
									label: 'Make Copy',
									className: 'btn-warning',
									callback: function () { callback('duplicate'); }
								},
								overwrite: {
									label: 'Overwrite',
									className: 'btn-primary',
									callback: function () { callback('overwrite'); }
								}
							}
						});
					}

					askFolderChoice().then(selectedChoice => {
						self.ManageJsonFile.file(null);
						self.ManageJsonFile.fileName('');
						$('#uploadFileModal').modal('hide');
						$('#uploadFileModal input[type=file]').val('');

						useSelectedFolder = selectedChoice;

						let folderPromises = [];
						let distinctFolders = [];

						if (!useSelectedFolder) {
							distinctFolders = _.uniq(_.map(reports, function (r) {
								return r.folder || r.folderName || "Imported Reports";
							}));
						}

						distinctFolders.forEach(function (folderName) {
							let existingFolder = _.find(self.allFolders, function (f) {
								return f.FolderName === folderName;
							});

							if (existingFolder) {
								folderPromises.push(Promise.resolve(existingFolder.Id));
							} else {
								const p = ajaxcall({
									url: options.apiUrl,
									data: {
										method: "/ReportApi/SaveFolderData",
										model: JSON.stringify({
											folderData: JSON.stringify({ Id: 0, FolderName: folderName })
										})
									}
								}).done(function (d) {
									if (d.d) d = d.d;
									const newFolder = {
										Id: d, FolderName: folderName, isSelected: ko.observable(false),
										canEdit: true, canDelete: true, UserId: '', UserRoles: '', ViewOnlyUserId: '', DeleteOnlyUserId: '',
										ViewOnlyUserRoles: '', DeleteOnlyUserRoles: '', ClientId: ''
									};
									self.allFolders.push(newFolder);
									self.Folders(self.allFolders);
								});
								folderPromises.push(p);
							}
						});

						$.when.apply($, folderPromises).done(function () {
							importReportsInOrder(reports, function (report) {
								const folder = useSelectedFolder ? self.SelectedFolder()
									: _.find(self.allFolders, f => f.FolderName === (report.folder || report.folderName || "Imported Reports"));
								if (!folder) return;
								const folderId = folder.Id;

								const reportName = report.reportName;
								const existingReport = _.find(self.SavedReports(), function (r) {
									return r.folderId == folderId && r.reportName === reportName;
								});

								const importReport = function (action) {
									const reportview = new reportViewModel(options);
									reportview.adminMode(true);
									report.data = report.data || {};
									report.data.FolderID = folderId;
									report.data.checkFields = true;

									if (existingReport && action === 'overwrite') {
										report.data.ReportID = existingReport.reportId;
									} else {
										report.data.ReportID = 0;
										if (action === 'duplicate') {
											report.data.ReportName = reportName + " Copy";
										}
									}

									var currentUserId = self.currentUserId;
									if (currentUserId) {
										var existingIds = (report.data.UserId || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
										if (existingIds.indexOf(currentUserId) === -1) {
											existingIds.push(currentUserId);
											report.data.UserId = existingIds.join(',');
										}
									}

									reportview.RunReport(true, true, false, report.data);
									return $.when(reportview.importRequest).then(function () {
										return { reportId: reportview.ReportID(), reportName: report.data.ReportName, folderName: folder.FolderName };
									});
								};

								if (existingReport) {
									const def = $.Deferred();
									handleOverwriteConfirmation(reportName, function (action) {
										if (action === 'cancel') def.resolve({ reportId: existingReport.reportId, reportName: existingReport.reportName, folderName: folder.FolderName });
										else importReport(action).then(def.resolve, def.reject);
									});
									return def.promise();
								}
								return importReport();
							}).done(function () {
								setTimeout(function () {
									self.loadFolders().done(function () {
										self.LoadAllSavedReports();
									});
								}, 1000);
							});
						});

					});

				} catch (e) {
					toastr.error('Invalid JSON file: ' + e.message);
				}
			};

			reader.onerror = function () {
				toastr.error('Error reading file.');
			};

			reader.readAsText(file);
		}
	};

	// Schedule Report Modal
	self.buildScheduleSummary = function (s) {
		if (!s) return '';
		var time = (s.SelectedHour || '12') + ':' + (s.SelectedMinute || '00') + ' ' + (s.SelectedAmPm || 'PM');
		switch (s.SelectedOption) {
			case 'hour': return 'Every hour';
			case 'once': return 'Once on ' + (s.SelectedDates || '') + ' at ' + time;
			case 'day': return 'Every day at ' + time;
			case 'week': return 'Weekly on ' + (s.SelectedDays || '(days)') + ' at ' + time;
			case 'month': return 'Monthly on day ' + (s.SelectedDates || '(dates)') + ' at ' + time;
			case 'year': return 'Yearly in ' + (s.SelectedMonths || '(months)') + ' on ' + (s.SelectedDates || '(dates)') + ' at ' + time;
			default: return (s.SelectedOption || '') + ' at ' + time;
		}
	};

	self.scheduleFilterGroups = ko.observableArray([]);
	self.scheduleFilterHost = {
		FilterGroups: self.scheduleFilterGroups,
		RemoveFilterGroup: function (g) { self.scheduleFilterGroups.remove(g); }
	};

	// Columns of the schedule's Email List, offered as filter values while editing a schedule's filters.
	self.scheduleEmailListColumns = ko.observableArray([]);
	self.scheduleFilterEditing = ko.observable(false);
	self.loadScheduleEmailListColumns = function (s) {
		self.scheduleEmailListColumns([]);
		if (!s || !s.EmailQueryId || !options.previewEmailListUrl) return;
		ajaxcall({ url: options.previewEmailListUrl, type: 'GET', noBlocking: true, data: { id: s.EmailQueryId } }).done(function (x) {
			if (x.d) x = x.d;
			if (x && x.success) self.scheduleEmailListColumns(x.columns || []);
		});
	};

	self.loadFiltersIntoGroups = function (rootGroups, filters) {
		function add(list, group) {
			if (!list || !list.length) return;
			_.forEach(list, function (e) {
				if (!e.FieldId && !e.FilterSettings) {
					group = (group == null) ? rootGroups()[0] : group.AddFilterGroup({ AndOr: e.AndOr });
				} else {
					if (group == null) group = rootGroups()[0];
					group.AddFilter(e, false, false);
				}
				add(e.Filters, group);
			});
		}
		add(filters, null);
	};

	self.validateScheduleFilter = function () {
		var editor = $('#schedule-filter-editor');
		var inputs = editor.find('input:visible, select:visible').add(editor.find('.dr-filter-editor').find('input, select')), isValid = true;
		$('.needs-validation').removeClass('was-validated');
		for (var i = 0; i < inputs.length; i++) {
			$(inputs[i]).removeClass('is-invalid');
			if (!self.isInputValid(inputs[i])) {
				isValid = false;
				$('.needs-validation').addClass('was-validated');
				$(inputs[i]).addClass('is-invalid');
				var filterRow = $(inputs[i]).closest('.dr-filter-row');
				var filterData = filterRow.length ? ko.dataFor(filterRow[0]) : null;
				if (filterData && filterData.editing) filterData.editing(true);
			}
		}
		if (!isValid) toastr.error('Please complete the filter values before applying');
		return isValid;
	};

	// The report's current filters, serialized (used as the default for a new schedule).
	self.getCurrentScheduleFilters = function () {
		try { return JSON.stringify(self.BuildFilterData(self.FilterGroups())); } catch (e) { return ''; }
	};

	// Compact plain-English summary of a schedule's report-filter JSON. Kept byte-for-byte in sync
	// with ReportHandlerService.BuildFilterDisplay (C#) so the report modal and Setup page read alike.
	// Returns '' when there's no filter; callers show "Report default filters" for the empty case.
	self.buildFilterSummaryFromJson = function (filtersJson) {
		if (!filtersJson) return '';
		try {
			var arr = typeof filtersJson === 'string' ? JSON.parse(filtersJson) : filtersJson;
			var parts = [];
			(function walk(list) {
				_.forEach(list, function (f) {
					if (f.FieldId) {
						var fld = _.find(self.SelectedFields(), function (x) { return x.fieldId == f.FieldId; });
						var name = fld && fld.fieldName ? fld.fieldName : ('Field ' + f.FieldId);
						var val = f.EmailListColumn ? ('[Email List: ' + f.EmailListColumn + ']') : ((f.Value1 != null && f.Value1 !== '') ? f.Value1 : '');
						parts.push({ andOr: (f.AndOr || 'and').toLowerCase(), text: (name + ' ' + (f.Operator || '') + (val ? ' ' + val : '')).trim() });
					}
					if (f.Filters && f.Filters.length) walk(f.Filters);
				});
			})(arr);
			return _.map(parts, function (x, i) { return (i === 0 ? '' : x.andOr + ' ') + x.text; }).join(' ');
		} catch (e) { return ''; }
	};

	// Whitelist only the persistable schedule fields (drops audit fields like Created/Modified,
	// which come back as DateTime.MinValue /Date(-62135575200000)/ and break server deserialization).
	self.cleanScheduleForSave = function (s) {
		function cleanDate(v) {
			if (!v) return null;
			if (typeof v === 'string') {
				var mm = v.match(/\/Date\((-?\d+)\)\//);
				if (mm) return parseInt(mm[1]) > 0 ? new Date(parseInt(mm[1])).toISOString() : null;
			}
			return v;
		}
		return {
			Id: s.Id || 0,
			UserId: s.UserId || '',
			EmailTo: s.EmailTo || '',
			EmailQueryId: s.EmailQueryId || 0,
			Schedule: s.Schedule || '',
			Format: s.Format || '',
			SelectedOption: s.SelectedOption || '',
			SelectedDays: s.SelectedDays || '',
			SelectedDates: s.SelectedDates || '',
			SelectedMonths: s.SelectedMonths || '',
			SelectedHour: s.SelectedHour || '',
			SelectedMinute: s.SelectedMinute || '',
			SelectedAmPm: s.SelectedAmPm || '',
			ScheduleStart: cleanDate(s.ScheduleStart),
			ScheduleEnd: cleanDate(s.ScheduleEnd),
			Timezone: s.Timezone || s.TimeZone || '',
			DataFilters: s.DataFilters || '',
			Filters: s.Filters || ''
		};
	};

	self.scheduleReportModal = {
		reportId: ko.observable(null),
		reportName: ko.observable(''),
		schedules: ko.observableArray([]),
		loading: ko.observable(false),
		viewMode: ko.observable('list'),   // 'list' | 'edit' | 'filter'
		scheduleSummary: function (s) { return self.buildScheduleSummary(s); },
		filterSummary: function (s) { return self.buildFilterSummaryFromJson(s ? s.Filters : '') || 'Report default filters'; },
		filterEditingSchedule: null,
		formatSummary: function (s) {
			if (!s || !s.Format) return '';
			try { var f = typeof s.Format === 'string' && s.Format.charAt(0) === '{' ? JSON.parse(s.Format) : { exportFormat: s.Format }; return f.exportFormat || ''; }
			catch (e) { return s.Format; }
		},

		loadSchedules: function () {
			var m = self.scheduleReportModal;
			ajaxcall({
				url: options.apiUrl,
				data: {
					method: "/ReportApi/GetReportSchedules",
					model: JSON.stringify({
						reportId: m.reportId(),
						adminMode: self.adminMode(),
						userIdForSchedule: self.userIdForSchedule,
						bypassThrottle: true
					})
				}
			}).done(function (result) {
				if (result && result.d) { result = result.d; }
				if (result && result.result) { result = result.result; }
				m.schedules(_.isArray(result) ? result : []);
				m.viewMode('list');
				m.loading(false);
			}).fail(function () {
				m.schedules([]);
				m.viewMode('list');
				m.loading(false);
			});
		},

		addSchedule: function () {
			self.scheduleBuilder.clear();
			self.scheduleBuilder.hasSchedule(true);
			self.scheduleBuilder.scheduleId(0);
			self.scheduleBuilder.filters(self.getCurrentScheduleFilters());   // default = report's current filters
			self.scheduleReportModal.viewMode('edit');
		},

		editSchedule: function (s) {
			self.scheduleBuilder.fromJs(s);
			self.scheduleBuilder.hasSchedule(true);
			self.scheduleReportModal.viewMode('edit');
		},

		changeFilter: function (s) {
			var m = self.scheduleReportModal;
			m.filterEditingSchedule = s;
			var root = new filterGroupViewModel({ isRoot: true, parent: self, options: options, isSchedule: true });
			self.scheduleFilterGroups([root]);
			var filters = (s && s.Filters) ? JSON.parse(s.Filters) : self.BuildFilterData(self.FilterGroups());
			self.loadFiltersIntoGroups(self.scheduleFilterGroups, filters);
			m.viewMode('filter');
			self.loadScheduleEmailListColumns(s);
			self.scheduleFilterEditing(true);
		},

		applyScheduleFilter: function () {
			var m = self.scheduleReportModal;
			if (!m.filterEditingSchedule) { m.loadSchedules(); return; }
			if (!self.validateScheduleFilter()) return;
			self.scheduleEmailListColumns([]);
			self.scheduleFilterEditing(false);
			m.filterEditingSchedule.Filters = JSON.stringify(self.BuildFilterData(self.scheduleFilterGroups()));
			m.persistSchedule(m.filterEditingSchedule);
		},

		resetScheduleFilter: function () {
			self.scheduleEmailListColumns([]);
			self.scheduleFilterEditing(false);
			var m = self.scheduleReportModal;
			if (!m.filterEditingSchedule) { m.loadSchedules(); return; }
			m.filterEditingSchedule.Filters = '';
			m.persistSchedule(m.filterEditingSchedule);
		},

		previewSql: function (s) {
			var m = self.scheduleReportModal;
			ajaxcall({
				url: options.apiUrl,
				data: {
					method: "/ReportApi/GetScheduleSql",
					model: JSON.stringify({ adminMode: self.adminMode(), reportId: m.reportId(), scheduleId: s.Id })
				}
			}).done(function (x) {
				if (x.d) x = x.d;
				if (x.result) x = x.result;
				if (!x || !x.sql) { toastr.error((x && x.Message) || 'Could not build the SQL for this schedule'); return; }
				self.ReportResult().ReportSql(formatReportCode(x.sql));
				$("#sqlModal").modal('show');
			}).fail(function () { toastr.error('Could not build the SQL for this schedule'); });
		},

		deleteSchedule: function (s) {
			var m = self.scheduleReportModal;
			bootbox.confirm("Delete this schedule?", function (r) {
				if (!r) return;
				ajaxcall({
					url: options.apiUrl,
					data: {
						method: "/ReportApi/DeleteReportSchedule",
						model: JSON.stringify({
							adminMode: self.adminMode(),
							reportId: m.reportId(),
							scheduleId: s.Id
						})
					}
				}).done(function () {
					toastr.success('Schedule deleted');
					m.loadSchedules();
				}).fail(function () { toastr.error('Failed to delete schedule'); });
			});
		},

		backToList: function () {
			self.scheduleEmailListColumns([]);
			self.scheduleFilterEditing(false);
			self.scheduleReportModal.loadSchedules();
		},

		persistSchedule: function (scheduleData) {
			var m = self.scheduleReportModal;
			return ajaxcall({
				url: options.apiUrl.replace('CallReportApi', 'CallPostReportApi'),
				type: 'POST',
				data: JSON.stringify({
					method: "/ReportApi/SaveReportSchedule",
					model: JSON.stringify({
						adminMode: self.adminMode(),
						reportId: m.reportId(),
						scheduleData: JSON.stringify(self.cleanScheduleForSave(scheduleData))
					})
				})
			}).done(function () {
				toastr.success('Schedule saved');
				m.loadSchedules();
			}).fail(function () { toastr.error('Failed to save schedule'); });
		},

		saveSchedule: function () {
			var m = self.scheduleReportModal;
			var scheduleData = self.scheduleBuilder.toJs();

			// Unchecked "Set Schedule": delete if it was an existing row, else just go back.
			if (!scheduleData) {
				var editingId = self.scheduleBuilder.scheduleId();
				if (editingId > 0) {
					m.deleteSchedule({ Id: editingId });
				} else {
					m.loadSchedules();
				}
				return;
			}

			if (!self.isScheduleFormValid($('#modal-schedule-report'), scheduleData)) return;

			m.persistSchedule(scheduleData);
		}
	};

	self.isScheduleFormValid = function (modal, scheduleData) {
		var curInputs = modal.find('input[required]:visible, select[required]:visible');
		var isValid = true;
		curInputs.removeClass('is-invalid');
		for (var i = 0; i < curInputs.length; i++) {
			if (!self.isInputValid(curInputs[i])) {
				isValid = false;
				$(curInputs[i]).addClass('is-invalid');
			}
		}
		var emailInput = modal.find('input[data-bind*="emailTo"]');
		var emailListSelect = modal.find('select[data-bind*="emailQueryId"]');
		emailListSelect.removeClass('is-invalid');
		var usesEmailQuery = scheduleData.UseEmailQuery === true;
		if (usesEmailQuery && !(scheduleData.EmailQueryId > 0)) {
			emailListSelect.addClass('is-invalid');
			toastr.error('Please choose an Email List');
			return false;
		}
		var emailMissing = !usesEmailQuery && (!scheduleData.EmailTo || scheduleData.EmailTo.trim() === '');
		if (emailMissing) emailInput.addClass('is-invalid');
		if (!isValid || emailMissing) {
			toastr.error(emailMissing ? 'Email is required to save a schedule' : 'Please complete the required fields');
			return false;
		}

		var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
		var emails = (scheduleData.EmailTo || '').split(',').map(function (e) { return e.trim(); }).filter(function (e) { return e !== ''; });
		if (!usesEmailQuery && !emails.every(function (e) { return emailRegex.test(e); })) {
			emailInput.addClass('is-invalid');
			toastr.error('Please enter valid email address(es)');
			return false;
		}
		return true;
	};

	$(document).off('shown.bs.modal.schedopts').on('shown.bs.modal.schedopts', '#pdfOptionsScheduleModal, #wordOptionsScheduleModal', function () {
		$(this).css('z-index', 1065);
		$('.modal-backdrop').last().css('z-index', 1060);
	});

	self.openScheduleModal = function (report) {
		var m = self.scheduleReportModal;
		m.reportId(report.reportId);
		m.reportName(report.reportName);
		m.schedules([]);
		m.viewMode('list');
		m.loading(true);
		self._skipPopulateReportRun = true;
		self.LoadReport(report.reportId, true, '', true).done(function () {
			self._skipPopulateReportRun = false;
			m.loadSchedules();
		}).fail(function () {
			self._skipPopulateReportRun = false;
			m.loadSchedules();
		});
	};

	self.reportsInFolder = ko.computed(function () {
		if (self.SelectedFolder() == null) {
			return [];
		}

		return _.chain(self.SavedReports())
			.filter(function (x) {
				return x.folderId == self.SelectedFolder().Id
					&& (self.adminMode() || !x.showAdminOnly || !x.showAdminOnly())
					&& (self.adminMode() || !x.isSubReportOnly || !x.isSubReportOnly());
			})
			.sortBy(function (x) {
				return x.reportName.toLowerCase();
			})
			.value();
	});
	// Breadcrumb trail — selected folder se root tak
	self.folderBreadcrumb = ko.computed(function () {
		var trail = [];
		var current = self.SelectedFolder();
		if (!current) return trail;

		var folderMap = {};
		_.each(self.allFolders || [], function (f) { folderMap[f.Id] = f; });

		while (current) {
			trail.unshift(current);  // front mein add karo
			current = current.ParentFolderId ? folderMap[current.ParentFolderId] : null;
		}
		return trail;
	});
	self.breadcrumbItems = ko.computed(function () {
		var items = [];
		items.push({
			FolderName: 'All Folders',
			isActive: false,
			isStatic: true,
			onClick: function () {
				self.SelectedFolder(null);
				self.searchReports('');
			}
		});
		var trail = self.folderBreadcrumb();
		_.each(trail, function (folder, index) {
			items.push({
				FolderName: folder.FolderName,
				isActive: index === trail.length - 1 && !self.searchReports(),
				isStatic: false,
				onClick: function () { self.SelectedFolder(folder); }
			});
		});
		if (self.searchReports()) {
			items.push({
				FolderName: 'Search Results',
				isActive: true,
				isStatic: true,
				onClick: function () { }
			});
		}
		return items;
	});
	self.subFoldersInFolder = ko.computed(function () {
		if (!self.SelectedFolder()) return [];
		return self.SelectedFolder().children();
	});
	// Navigates up one folder level (to the parent when inside a sub folder, else back to root).
	self.goBackFolder = function () {
		var current = self.SelectedFolder();
		var parent = current && current.ParentFolderId
			? _.find(self.allFolders || [], function (x) { return x.Id == current.ParentFolderId; })
			: null;
		self.SelectedFolder(parent || null);
		self.searchReports('');
		$('#search-report').val([]).trigger('change');
	};
	var tokenKey = 'token-key';
	var token = JSON.parse(localStorage.getItem(tokenKey));
	self.searchFieldsInReport = {
		language: {
			noResults: function () {
				return 'Search for text or select a field';
			},
			searching: function () {
				return 'Search for text or select a field';
			},
			errorLoading: function () {
				return 'Search for text or select a field';
			}
		},
		headers: { "Authorization": "Bearer " + token },
		selectedOption: ko.observable(),
		url: options.apiUrl,
		query: function (params) {
			self.searchReports(params.term);
			$('.select2-selection__placeholder').text(params.term);
			if (params.term && params.term.length <= 2) return;
			return params.term ? {
				method: "/ReportApi/ParseQuery",
				model: JSON.stringify({
					token: params.term,
					text: '',
					onlyInReports: true
				})
			} : {};
		},
		processResults: function (data) {
			if (data.d) data = data.d;
			var items = _.map(data, function (x) {
				return { id: x.fieldId, text: x.tableDisplay + ' > ' + x.fieldDisplay, type: 'Field', dataType: x.fieldType, foreignKey: x.foreignKey, tableId: x.tableId };
			});

			return {
				results: items
			};
		}
	}

	self.searchFieldsInReport.selectedOption.subscribe(function (x) {
		if (!x) {
			self.searchReports('');
		}
	});

	self.reportsInSearch = ko.observableArray([]);
	self.foldersInSearch = ko.observableArray([]);

	self.searchForReports = function () {
		self.searchReports($('#search-input').text());
	}

	self.searchReports.subscribe(function (x) {
		if (x) {
			var term = x.toLowerCase();

			self.foldersInSearch(_.filter(self.Folders(), function (folder) {
				if (folder.ShowAdminOnly && !self.adminMode()) {
					return false;
				}
				return folder.FolderName.toLowerCase().indexOf(term) >= 0
					|| (folder.UserId && folder.UserId.toLowerCase().indexOf(term) >= 0)
					|| (folder.ViewOnlyUserId && folder.ViewOnlyUserId.toLowerCase().indexOf(term) >= 0)
					|| (folder.DeleteOnlyUserId && folder.DeleteOnlyUserId.toLowerCase().indexOf(term) >= 0)
					|| (folder.UserRoles && folder.UserRoles.toLowerCase().indexOf(term) >= 0)
					|| (folder.ViewOnlyUserRoles && folder.ViewOnlyUserRoles.toLowerCase().indexOf(term) >= 0)
					|| (folder.DeleteOnlyUserRoles && folder.DeleteOnlyUserRoles.toLowerCase().indexOf(term) >= 0)
					|| (folder.ClientId && folder.ClientId.toString().toLowerCase().indexOf(term) >= 0);
			}));

			ajaxcall({
				url: options.apiUrl,
				data: {
					method: "/ReportApi/FindReports",
					model: JSON.stringify({
						token: x,
						adminMode: self.adminMode()
					})
				}
			}).done(function (reports) {
				self.reportsInSearch([]);
				if (reports.d) { reports = reports.d; }

				// supplement API results with client-side access field matches
				_.each(self.SavedReports(), function (report) {
					var alreadyMatched = _.find(reports, function (r) { return r.reportId == report.reportId; });
					if (!alreadyMatched) {
						var accessMatch = (report.userId && report.userId.toLowerCase().indexOf(term) >= 0)
							|| (report.viewOnlyUserId && report.viewOnlyUserId.toLowerCase().indexOf(term) >= 0)
							|| (report.deleteOnlyUserId && report.deleteOnlyUserId.toLowerCase().indexOf(term) >= 0)
							|| (report.userRole && report.userRole.toLowerCase().indexOf(term) >= 0)
							|| (report.viewOnlyUserRole && report.viewOnlyUserRole.toLowerCase().indexOf(term) >= 0)
							|| (report.deleteOnlyUserRole && report.deleteOnlyUserRole.toLowerCase().indexOf(term) >= 0)
							|| (report.clientId && report.clientId.toString().toLowerCase().indexOf(term) >= 0);
						if (accessMatch) {
							reports.push({ reportId: report.reportId, message: '' });
						}
					}
				});

				if (reports.length > 0) {
					self.reportsInSearch(_.filter(self.SavedReports(), function (x) {
						if (!self.adminMode() && x.showAdminOnly && x.showAdminOnly()) {
							return false;
						}
						if (!self.adminMode() && x.isSubReportOnly && x.isSubReportOnly()) {
							return false;
						}
						var parentFolder = _.find(self.Folders(), function (f) {
							return f.Id == x.folderId;
						});
						if (!parentFolder &&  !self.adminMode()) {
							return false; 
						}
						var match = _.find(reports, function (y) {
							return x.reportId == y.reportId;
						});

						x.message = match ? match.message : '';
						return match != null;
					}));
				}
			});
		}
		else {
			self.foldersInSearch([]);
			self.reportsInSearch().forEach(x => x.message = '');
		}
	});

	self.clearReport = function () {
		self.ReportName("");
		self.ReportDescription("");
		self.ReportType("List");
		self.FolderID(self.SelectedFolder() == null ? 0 : self.SelectedFolder().Id);
		self.ReportHeaderId(0);
		self.UseCustomReportHeader(false);
		self.customReportHeaderHtml('');
		self.loadReportHeadersList();
		self.pager.sortColumn('');
		self.pager.currentPage(1);

		self.ChosenFields([]);
		
		self.SelectedFields([]);
		self.SelectFields([]);
		self.SelectedField(null);
		self.SelectedProc(null);
		self.SelectedTable(null);

		self.IncludeSubTotal(false);
		self.IncludeColumnTotal(false);
		self.EditFiltersOnReport(false);
		self.ShowUniqueRecords(false);
		self.ShowExpandOption(false);
		self.bypassEnabled(false);
		self.bypassMode("all");
		self.bypassSpecificIds([]);
		self.DontExecuteOnRun(false);
		self.ShowFilterDetails(false);
		self.AggregateReport(false);
		self.SortByField(null);
		self.SortDesc(false);
		self.FilterGroups([]);
		self.ReportID(0);
		self.SaveReport(self.CanSaveReports());
		self.scheduleBuilder.clear();
		self.SortFields([]);
		self.isFormulaField(false);
		self.isFunctionField(false);
		self.selectedFunction(null);
		self.maxRecords(false);
		self.changePageSize(false);
		self.noHeaderRow(false);
		self.noDashboardBorders(false);
		self.widgetBorder('');
		self.widgetBorderColor('');
		self.showPriorInKpi(false);
		self.OnlyTop(null);
		self.lastPickedField(null);
		self.OuterGroupColumns([]);
		self.barChartHorizontal(false);
		self.pieChartDonut(false);
		self.lineChartArea(false);
		self.barChartStacked(false);
		self.comboChartType('bars');
		self.resetChartTypeOptions();
		self.heatMapOptions.showMarker(false);
		self.selectedStyle('default');
		self.reportHtml('');
		self.DefaultPageSize(30);
		self.reportRan(false);
		self.cardView(false);
		self.dontGroupCustom(false);
		self.executingReport = false;
		self.queryPrompt = "";
		self.isDirty(false);
		self.clearTableSettings();
		self.clearKpiSettings(true);
		self.subReports([]);
		self.isSubReportOnly(false);
		self.ShowAdminOnly(false);
		self.editingSubReportParentId(null);
		self.editingSubReportParentName('');
		self.clearManageAccess();	

		self.clearAiAssistant();
	};
	self.currentUserManageAccess = function () {
		self.manageAccess.clientId('');
		self.manageAccess.setupList(self.manageAccess.users, self.currentUserId || '');
		self.manageAccess.setupList(self.manageAccess.userRoles, '');
		self.manageAccess.setupList(self.manageAccess.viewOnlyUserRoles, '');
		self.manageAccess.setupList(self.manageAccess.viewOnlyUsers, '');
		self.manageAccess.setupList(self.manageAccess.deleteOnlyUserRoles,'');
		self.manageAccess.setupList(self.manageAccess.deleteOnlyUsers, '');
	}
	self.clearManageAccess = function () {
		self.manageAccess.clientId('');
		self.manageAccess.setupList(self.manageAccess.users, '');
		self.manageAccess.setupList(self.manageAccess.userRoles, '');
		self.manageAccess.setupList(self.manageAccess.viewOnlyUserRoles, '');
		self.manageAccess.setupList(self.manageAccess.viewOnlyUsers, '');
		self.manageAccess.setupList(self.manageAccess.deleteOnlyUserRoles, '');
		self.manageAccess.setupList(self.manageAccess.deleteOnlyUsers, '');
		self.manageAccess.showManageUsers(false),
		self.manageAccess.showViewUsers(false),
		self.manageAccess.showDeleteUsers(false),
		self.manageAccess.showManageRoles(false),
		self.manageAccess.showViewRoles(false),
		self.manageAccess.showDeleteRoles(false)
	}
	self.clearManageFolderAccess = function () {
		self.manageFolderAccess.clientId('');
		self.manageFolderAccess.setupList(self.manageFolderAccess.users, '');
		self.manageFolderAccess.setupList(self.manageFolderAccess.userRoles, '');
		self.manageFolderAccess.setupList(self.manageFolderAccess.viewOnlyUserRoles, '');
		self.manageFolderAccess.setupList(self.manageFolderAccess.viewOnlyUsers, '');
		self.manageFolderAccess.setupList(self.manageFolderAccess.deleteOnlyUserRoles, '');
		self.manageFolderAccess.setupList(self.manageFolderAccess.deleteOnlyUsers, '');
		self.manageFolderAccess.showManageUsers(false),
		self.manageFolderAccess.showViewUsers(false),
		self.manageFolderAccess.showDeleteUsers(false),
		self.manageFolderAccess.showManageRoles(false),
		self.manageFolderAccess.showViewRoles(false),
		self.manageFolderAccess.showDeleteRoles(false)
	}
	self.SelectedProc.subscribe(function (proc) {
		if (proc == null) {
			return;
		}
		self.ChooseFields([]);
		self.SelectedFields([]);
		self.selectedTableFields = [];

		var displayFields = _.filter(proc.Columns, function (x) { return x.DoNotDisplay == false; });

		var selectedFields = _.map(displayFields, function (e) {
			var match = ko.toJS(proc.SelectedFields && proc.SelectedFields.length ? _.find(proc.SelectedFields, { fieldName: e.DisplayName }) : null);
			var field = match || self.getEmptyFormulaField();
			field.isFormulaField = false;
			field.isFunctionField = false;
			field.fieldName = e.DisplayName;
			field.tableName = proc.DisplayName;
			field.procColumnId = e.Id;
			field.procColumnName = e.ColumnName;
			return self.setupField(field)
		});

		proc.SelectedFields = null;
		self.SelectedFields(selectedFields);

		var allHidden = true;
		var parameters = _.map(proc.Parameters, function (e) {
			var match = ko.toJS(proc.SelectedParameters && proc.SelectedParameters.length ? _.find(proc.SelectedParameters, { ParameterName: e.ParameterName }) : null);
			e.operators = ['='];
			if (e.ForeignKey) e.operators.push('in');

			if (e.ParameterValue) e.operators.push('is default');
			if (!e.Required) e.operators.push('is blank');
			if (!e.Required) e.operators.push('is null');

			if (e.Operator) {
				e.Operator(match ? match.Operator : '=');
				e.Value(match ? match.Value : e.ParameterValue);
			}
			else {
				e.Operator = ko.observable(match ? match.Operator : '=');
				e.Value = ko.observable(match ? match.Value : e.ParameterValue);
				e.fmtValue = ko.observable(match ? match.Value : e.ParameterValue);

				e.Operator.subscribe(function (newValue) {
					if (newValue == 'is default') {
						e.Value(e.ParameterValue);
					}
				});
			}
			e.Value.subscribe(function (value) {
				e.fmtValue(value)
			})
			if (!e.ValueIn) {
				e.Value2 = ko.observable(null);
				e.fmtValue2 = ko.observable(null);
				e.Valuetime = ko.observable();
				e.Valuetime2 = ko.observable();
				e.ValueIn = ko.observableArray([]);
				e.ParentIn = ko.observableArray([]);
				e.ParentList = ko.observableArray([]);
				e.SearchLookupList = function () { };
				e.SearchParentList = function () { };
				e.SelectAllLookup = function () { e.ValueIn(_.map(e.LookupList(), 'id')); };
				e.IsConditionalFilter = false;
			}
			e.ValueIn(e.Operator() == 'in' && e.Value() ? String(e.Value()).split(',') : []);
			var prmField = {
				fieldId: e.Id,
				hasForeignKey: e.ForeignKey,
				fieldType: e.ParameterDataTypeString,
				hasForeignParentKey: false,
				dateFormat: ko.observable(),
				fieldFormat: ko.observable(),
				uiId: generateUniqueId(),
				isProcParameter: true
			};
			prmField.fieldFilter = e.operators;
			prmField.selectedFilterName = e.DisplayName;
			prmField.forced = false;
			e.filterOnFly = ko.observable(match ? match.FilterOnFly === true : false);
			prmField.filterOnFly = e.filterOnFly;
			e.Field = ko.observable(prmField);
			e.Apply = ko.observable(true);
			e.LookupList = ko.observableArray([]);
			if (e.Value()) {
				_.forEach(e.ValueIn().length ? e.ValueIn() : [e.Value()], function (v) { e.LookupList.push({ id: v, text: v }); });
			}
			if (!e.openFlyEditor) drFlyPill(e, self);
			if (e.ForeignKey && !self.isPrintPage()) {
				ajaxcall({
					url: options.apiUrl,
					data: {
						method: "/ReportApi/GetPrmLookupList",
						model: JSON.stringify({ parameterId: e.Id, procId: proc.Id, dataFilters: options.dataFilters })
					}
				}).done(function (result) {
					if (result.d) { result = result.d; }
					if (result.result) { result = result.result; }
					ajaxcall({
						type: 'POST',
						url: options.lookupListUrl,
						data: JSON.stringify({ lookupSql: result.sql, connectKey: result.connectKey, token: '' })
					}).done(function (list) {
						if (list.d) { list = list.d; }
						if (list.result) { list = list.result; }
						var saved = e.Value(), savedIn = e.ValueIn().slice();
						var chosen = savedIn.length ? savedIn : saved ? [saved] : [];
						var missing = _.reject(chosen, function (v) { return _.some(list, function (x) { return String(x.id) === String(v); }); });
						e.LookupList(list.concat(_.map(missing, function (v) { return { id: v, text: v }; })));
						if (saved && !e.Value()) e.Value(saved);
						if (savedIn.length) {
							e.ValueIn(_.map(savedIn, function (v) {
								return _.find(e.LookupList(), function (x) { return String(x.id) === String(v); }).id;
							}));
						}
					});
				});
			}

			if (!e.Hidden) {
				allHidden = false;
			}

			return e;
		});

		proc.SelectedParameters = null;
		self.Parameters(parameters);
		self.showParameters(!allHidden);
	});

	self.FindInFilterGroup = function (fieldId) {
		var found = false;
		_.forEach(self.FilterGroups(), function (g) {
			_.forEach(g.Filters(), function (x) {
				if (x.Field() && (x.Field().FieldId == fieldId || x.Field().fieldId == fieldId)) {
					found = true;
					return false;
				}
			});
		});

		return found;
	}

	self.lastPickedField = ko.observable();
	self.joinIds = ko.observable();
	self.SelectedFields.subscribe(function (fields) {		
		setTimeout(function () {
			self.RemoveInvalidFilters(self.FilterGroups());

			const joinTableIds = fields.length > 0
				? new Set(fields.map(field => field.joinTableIds).flat().filter(id => id))
				: null;
			self.joinIds(joinTableIds);
			self.CategorizedTables().forEach(category => {
				category.tables.forEach(table => {
					table.isEnabled(joinTableIds && joinTableIds.size > 0 ? joinTableIds.has(table.tableId) || !table.tableId : true);
				});
			});
			self.reportChanged();
			if (self.showHints()) self.initAggregateHelpTips();
		}, 500);

		var newField = fields.length > 0 ? fields[fields.length - 1] : null;
		if (newField && newField.isJsonColumn === true) return;
		if (newField && (newField.forceFilter || newField.forceFilterForTable)) {
			if (!self.FindInFilterGroup(newField.fieldId)) {
				var group = self.FilterGroups()[0];
				var newFilter = group.AddFilter();
				setTimeout(function () {
					newField.forced = true;
					newFilter.Field(newField);
				}, 250);
			}
		}

		if (newField) {
			self.lastPickedField(newField);

			// go through and see if we need to add forced by Table filters
			var forcedFiltersByTable = _.filter(self.selectedTableFields, function (x) { return x.forceFilterForTable == true });
			var otherFieldIds = _.filter(self.selectedTableFields, function (x) { return x.forceFilterForTable == false }).map(function (x) { return x.fieldId });
			var hasFields = _.find(fields, function (x) { return otherFieldIds.indexOf(x.fieldId) >= 0; });

			if (hasFields == null || forcedFiltersByTable.length == 0) return;
			for (var i = 0; i < forcedFiltersByTable.length; i++) {
				var tblField = forcedFiltersByTable[i];
				var match = _.find(self.SelectedFields(), function (x) { return x.fieldId == tblField.fieldId; })
				if (!match) {
					tblField.disabled(true);
					self.SelectedFields.push(tblField);
				}
			}
		}
	});

	self.jsonFields = ko.observableArray([]);
	self.lastPickedField.subscribe(function (newValue) {
		self.jsonFields([]);
		if (newValue) {
			if (newValue.fieldType == 'Json' && newValue.jsonStructure) {
				var jsonData = JSON.parse(newValue.jsonStructure);
				var jsonFields = _.map(Object.keys(jsonData), function (key) {
					var x = self.setupField(ko.toJS(newValue));
					x.isJsonColumn = true;
					x.jsonColumnName = key;
					x.selectedFieldName(x.selectedFieldName() + (" > " + key));
					x.isSelected = _.find(self.SelectedFields(), function (f) { return f.fieldId == x.fieldId && f.fieldType == 'Json' && f.jsonColumnName == x.jsonColumnName }) != null;
					return x;
				});

				self.jsonFields(jsonFields);
			}
		}
	});

	self.loadTableFields = function (table) {
		if (table.dynamicColumns == true) {
			return ajaxcall({
				url: options.getSchemaFromSql,
				type: 'POST',
				data: JSON.stringify({
					value: table.customTableSql,
					dynamicColumns: true,
					dataConnectKey: '',
					accountKey: ''
				})
			}).done(function (_table) {
				if (_table.d) { _table = _table.d; }
				if (_table.result) { _table = _table.result; }
				var flds = _.map(_table.Columns, function (x, i) {
					var e = {
						fieldId: x.Id,
						fieldName: x.DisplayName,
						fieldAggregate: [],
						fieldFilter: ['=', 'in', 'not in', 'like', 'not like', 'not equal', 'is blank', 'is not blank'],
						fieldType:  x.FieldType,
						isPrimary:  x.PrimaryKey,
						fieldDbName:  x.FieldName,
						fieldOrder:  x.DisplayOrder,
						hasForeignKey:  x.ForeignKey,
						foreignJoin:  x.ForeignJoin,
						foreignKey:  x.ForeignKeyField,
						foreignValue:  x.ForeignValueField,
						foreignTable:  x.ForeignTable,
						doNotDisplay:  x.DoNotDisplay,
						forceFilter:  x.ForceFilter,
						forceFilterForTable:  x.ForceFilterForTable,
						restrictedDateRange:  x.RestrictedDateRange,
						restrictedStartDate:  x.RestrictedStartDate,
						restrictedEndDate:  x.RestrictedEndDate,

						hasForeignParentKey:  x.ForeignParentKey,
						foreignParentApplyTo:  x.ForeignParentApplyTo,
						foreignParentKeyField:  x.ForeignParentKeyField,
						foreignParentValueField:  x.ForeignParentValueField,
						foreignParentTable:  x.ForeignParentTable,
						foreignParentRequired:  x.ForeignParentRequired,
						jsonStructure:  x.FieldType == "Json" ? x.JsonStructure : "",
						foreignFilterOnly:  x.ForeignFilterOnly,
						dynamicTableId: table.tableId,
						columnRoles: []
					};

					e.tableName = table.tableName;
					e.tableId = table.tableId;
					return self.setupField(e);
				});

				self.ChooseFields(flds);
				self.selectedTableFields = flds;
			});
		}
		else { 
			const tableIds = self.SelectedFields().map(field => field.tableId).join(',');

			return ajaxcall({
				url: options.apiUrl,
				data: {
					method: "/ReportApi/GetFields",
					model: JSON.stringify({
						tableId: table.tableId,
						includeDoNotDisplay: false,
						otherTableIds: tableIds
					})
				}
			}).done(function (fields) {
				if (fields.d) { fields = fields.d; }
				if (fields.result) { fields = fields.result; }
				var flds = _.map(fields, function (e, i) {
					var match = _.filter(self.SelectedFields(), function (x) { return x.fieldId == e.fieldId && (e.fieldType != 'Json' || !x.jsonColumnName); });
					if (match.length > 0) {
						return match[0];
					}
					else {
						e.tableName = table.tableName;
						e.tableId = table.tableId;
						return self.setupField(e);
					}
				});

				self.ChooseFields(flds);
				self.selectedTableFields = flds;
			});
		}
	}

	self.SelectedTable.subscribe(function (table) {
		self.SelectedProc(null);
		self.lastPickedField(null);
		self.jsonFields([]);
		if (!table) {
			self.ChooseFields([]);
			self.selectedTableFields = [];
			return;
		}
		// Get fields for Selected Table
		return self.loadTableFields(table);
	});

	self.MoveChosenFields = function () { // Move chosen fields to selected fields
		_.forEach(self.ChosenFields(), function (e) {
			if (_.filter(self.SelectedFields(), function (x) { return x.fieldId == e.fieldId; }).length > 0) {
				toastr.error(e.fieldName + " is already Selected");
			}
			else {
				self.SelectedFields.push(e);
			}
		});
	};

	self.MoveAllFields = function () { // Move chosen fields to selected fields
		_.forEach(self.ChooseFields(), function (e) {
			if (_.filter(self.SelectedFields(), function (x) { return x.fieldId == e.fieldId; }).length === 0) {
				self.SelectedFields.push(e);
			}
			if (_.filter(self.SelectedFields(), function (x) { return x.fieldName == e.fieldName && x.dynamicTableId == e.dynamicTableId; }).length === 0) {
				self.SelectedFields.push(e);
			}
		});
	};

	self.RemoveSelectedFields = function () {
		_.forEach(self.ChooseFields(), function (e) {
			self.SelectedFields.remove(e);
			self.SelectedFields.remove(function (x) {
				return (e.dynamicTableId !== null && e.dynamicTableId !== 0) && x.fieldName === e.fieldName;
			});
		});
	};

	self.isFormulaField = ko.observable(false);
	self.isFunctionField = ko.observable(false);
	self.formulaFields = ko.observableArray([]);
	self.formulaFieldLabel = ko.observable('');
	self.formulaDataFormat = ko.observable('')
	self.formulaType = ko.observable('build');
	self.formulaDecimalPlaces = ko.observable();
	self.selectedFunction = ko.observable();
	self.currentFormulaField = ko.observable(null);
	self.functionExpression = ko.observable('');
	self.functionExpressionEditor = {
		value: self.functionExpression,
		create: function (element) { return new functionEditor(options, element); },
		layout: function () { return self.isFunctionField(); }
	};
	self.designFunctionField = function () {
		self.functionExpression('');
		self.isFunctionField(true);
	}
	self.cancelFunctionField = function () {
		self.isFunctionField(false);
		self.clearFormulaField();
	};
	self.formulaPanelOpen = ko.pureComputed({
		read: function () { return self.isFormulaField(); },
		write: function (open) { if (open !== self.isFormulaField()) self.cancelFormulaField(); }
	});
	self.functionPanelOpen = ko.pureComputed({
		read: function () { return self.isFunctionField() && self.ReportType() === 'List'; },
		write: function (open) { if (open) self.designFunctionField(); else if (self.isFunctionField()) self.cancelFunctionField(); }
	});

	self.customSqlField = new sqlFieldModel({adminMode: self.adminMode()});
	self.hasAdvancedCustomFields = ko.pureComputed(function () { return self.adminMode() || self.hasPermission('AdvancedCustomFields'); });
	self.canUseAdvancedCustomFields = ko.pureComputed(function () { return !!ko.unwrap(self.appSettings.useSqlCustomField) && self.hasAdvancedCustomFields(); });

	ko.computed(function () {
		self.customSqlField.conditions();
		self.customSqlField.layout();
		if (self.customSqlField.usesHints() && self.customSqlField.operationReady()) {
			setTimeout(function () { self.textQuery.setupHints(); }, 0);
		}
	});

	self.formulaOnlyHasDateFields = ko.computed(function () {
		if (self.formulaType() === 'sql') return false;
		var allFields = self.formulaFields();
		if (allFields.length <= 0) return false;

		var result = true;
		_.forEach(allFields, function (x) {
			if ((x.setupFormula.constantValue() != '|Today|' && x.fieldType == 'Custom') || (!x.setupFormula.isParenthesesStart() && !x.setupFormula.isParenthesesEnd() && !x.setupFormula.isConstantValue() && x.fieldType && x.fieldType.indexOf("Date") < 0)) {
				result = false;
				return false;
			}
		});

		return result;
	});

	self.formulaFields.subscribe(function (value) {
		if (!value) return;
		var result = self.formulaOnlyHasDateFields();
		if (_formulaDateFormat && result) { self.formulaDataFormat(_formulaDateFormat); _formulaDateFormat = ''; }
		if (result && ['Days', 'Hours', 'Minutes', 'Seconds'].indexOf(self.formulaDataFormat()) < 0) self.formulaDataFormat('Days');
		if (!result && ['Days', 'Hours', 'Minutes', 'Seconds'].indexOf(self.formulaDataFormat()) >= 0) self.formulaDataFormat('String');
	});

	self.formulaHasConstantValue = ko.computed(function () {
		var allFields = self.formulaFields();
		if (allFields.length <= 0) return false;

		var result = false;
		_.forEach(allFields, function (x) {
			if (!x.setupFormula.isParenthesesStart() && !x.setupFormula.isParenthesesEnd() && x.setupFormula.isConstantValue()) {
				result = true;
				return false;
			}
		});
		return result;
	});

	self.additionalAggregateOptions = function (field, fieldFormat) {
		var response = [];
		switch (fieldFormat) {
			case "Decimal":
			case "Currency":
			case "Double":
			case "Integer":
			case "Number":
			case "Days":
			case "Hours":
			case "Minutes":
			case "Seconds":
				response.push("Sum");
				response.push("Average");
				response.push("Max");
				response.push("Min");
				break;
		}

		field.fieldAggregate = _.uniq(field.fieldAggregate.concat(response));
		field.fieldAggregateWithDrilldown = _.uniq(field.fieldAggregateWithDrilldown.concat(response));
	}

	self.refreshFormulaAggregates = function (field) {
		field.fieldAggregate = ['Group', 'Count'];
		field.fieldAggregateWithDrilldown = field.fieldAggregate.concat('Only in Detail').concat('Group in Detail').concat('Pivot').concat('Max').concat('Csv');
		self.additionalAggregateOptions(field, field.fieldFormat());
		if (field.aggregateVersion) field.aggregateVersion(field.aggregateVersion() + 1);
	};

	self.sharedCustomFields = ko.observableArray([]);
	self.selectedSharedCustomField = ko.observable();
	self.sharedCustomFieldPicker = {
		placeholder: 'Search for a Custom Field...',
		matcher: function (params, option) {
			var shared = _.find(self.sharedCustomFields(), { id: parseInt(option.id) });
			var text = shared ? (shared.name + ' ' + (shared.description || '')).toLowerCase() : '';
			return _.every(_.trim(params.term).toLowerCase().split(/\s+/), function (word) { return text.indexOf(word) >= 0; }) ? option : null;
		},
		templateResult: function (option) {
			var shared = _.find(self.sharedCustomFields(), { id: parseInt(option.id) });
			if (!shared) return $('<span></span>').text(option.text || '');
			var row = $('<div><div class="d-flex align-items-center gap-2"><span></span><span class="dr-tag dr-tag-type"></span></div></div>');
			row.find('span').first().text(shared.name).next().text(shared.dataFormat || 'String');
			if (shared.description) $('<div class="small text-muted"></div>').text(shared.description).appendTo(row);
			return row;
		},
		templateSelection: function (option) { return $('<span></span>').text(option.text || ''); }
	};
	self.selectedSharedCustomField.subscribe(function (id) {
		var shared = id && _.find(self.sharedCustomFields(), { id: id });
		if (shared) self.addSharedCustomField(shared);
	});
	self.customFieldChoice = ko.observable(null);
	self.canChooseCustomField = ko.pureComputed(function () {
		return !self.currentFormulaField() && !!ko.unwrap(self.appSettings.useSqlCustomField) && self.sharedCustomFields().length > 0;
	});
	self.customFieldView = ko.pureComputed({
		read: function () { return self.canChooseCustomField() ? self.customFieldChoice() || 'available' : 'new'; },
		write: function (view) { self.customFieldChoice(view); }
	});
	self.formulaFields.subscribe(function (items) { if (items && items.length) self.customFieldChoice('new'); });
	self.formulaFieldLabel.subscribe(function (label) { if (label) self.customFieldChoice('new'); });
	self.loadSharedCustomFields = function () {
		return ajaxcall({
			url: options.apiUrl,
			data: { method: "/ReportApi/GetSharedCustomFields", model: JSON.stringify({ adminMode: self.adminMode() }) },
			noBlocking: true
		}).done(function (result) {
			if (result.d) result = result.d;
			if (result.result) result = result.result;
			self.sharedCustomFields(result.fields || []);
		});
	};
	self.isFormulaField.subscribe(function (on) {
		self.customFieldChoice(null);
		self.selectedSharedCustomField(null);
		if (on && ko.unwrap(self.appSettings.useSqlCustomField)) self.loadSharedCustomFields();
	});
	self.addSharedCustomField = function (shared) {
		var field = self.getEmptyFormulaField();
		field.fieldName = shared.name;
		field.fieldFormat = shared.dataFormat || 'String';
		field.decimalPlaces = shared.decimalPlaces;
		field.formulaItems = [];
		field.fieldSettings = _.assign({}, JSON.parse(shared.fieldSettings || '{}'), { sharedCustomFieldId: shared.id, sharedFormat: field.fieldFormat + '|' + _.toString(shared.decimalPlaces) });
		setFieldFilters(field);
		self.SelectedFields.push(self.setupField(field));
		self.isFormulaField(false);
	};

	self.getEmptyFormulaField = function () {
		return {
			tableId:0,
			tableName: 'Custom',
			fieldName: self.formulaFieldLabel() || 'Custom',
			fieldFormat: self.formulaDataFormat() || 'String',
			decimalPlaces: self.formulaDecimalPlaces(),
			fieldType: 'Custom',
			aggregateFunction: '',
			filterOnFly: false,
			disabled: false,
			groupInGraph: false,
			dontSubTotal: false,
			hideInDetail: false,
			linkField: false,
			linkFieldItem: null,
			fieldAggregate: ['Group', 'Count'],
			fieldAggregateWithDrilldown: ['Group', 'Count'],
			isFormulaField: true,
			hasForeignKey: false,
			fieldFilter: ["=", "<>", ">=", ">", "<", "<="],
			formulaItems: self.formulaFields(),
			forceFilterForTable: false,
			fieldSettings: {
				formulaType: self.formulaType(),
				customSqlField: self.formulaType() == 'sql' ? self.customSqlField.toJSON() : {}
			}
		};
	};
	self.hasFunctionField = ko.computed(function () {
		var selectedHasFunction = self.SelectedFields().some(function (field) {
			return field.fieldSettings &&
				field.fieldSettings.functionConfig &&
				Object.keys(field.fieldSettings.functionConfig).length > 0;
		});
		return selectedHasFunction || self.isFunctionField();
	});
	self.selectedFieldsCanFilter = ko.computed(function () {
		return self.SelectedFields().filter(function (field) {
			return !(
				field.fieldSettings &&
				field.fieldSettings.functionConfig &&
				Object.keys(field.fieldSettings.functionConfig).length > 0
			);
		});
	});

	self.clearFormulaField = function () {
		self.formulaFields([]);
		self.formulaFieldLabel('');
		self.formulaDataFormat('String');
		self.formulaDecimalPlaces(null);
		self.customSqlField.clear();
		self.formulaType('build');
		self.currentFormulaField(null);
	};

	self.isFormulaField.subscribe(function (val) {
		self.clearFormulaField();
	});
	self.cancelFormulaField = function () {
		if (self.currentFormulaField() != null) {
			self.customSqlField.clear();
			self.currentFormulaField(null);
			self._editIndex = null;
		}
		self.isFormulaField(!self.isFormulaField());
	};
	self.removeField = function (field) {
		bootbox.confirm("Are you sure you would like to remove this field?", function (r) {
			if (r) {
				self.formulaFields.remove(field);
			}
		});
	};
	self.saveFunctionField = function () {

		if (!self.validateReport(true)) {
			toastr.error("Please correct validation issues");
			return;
		}

		var input = self.functionExpression();
		if (!input) {
			toastr.error("Please define your function");
			return;
		}
		ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/ValidateFunction",
				model: JSON.stringify({
					input: input
				})
			},
			noBlocking: true
		}).done(function (result) {
			if (result.d) result = result.d;
			result = result.processed;
			let field = self.currentFormulaField();
			if (field != null && field != undefined) {
				field.functionId = result.FunctionId;
				field.functionName = result.FunctionName;
				field.fieldName = self.formulaFieldLabel();
				if (ko.isObservable(field.selectedFieldName)) {
					field.selectedFieldName(field.tableName + " > " + field.fieldName);
				}
				field.fieldFormat(self.formulaDataFormat());
				field.decimalPlaces(self.formulaDecimalPlaces());
				self.refreshFormulaAggregates(field);
				result.input = input;
				field.fieldSettings = { functionConfig: result };
				self.SelectedFields.valueHasMutated();
				self.currentFormulaField(null);
			} else {
				var formulafield = self.getEmptyFormulaField();
				formulafield.functionId = result.FunctionId;
				formulafield.functionName = result.FunctionName;
				result.input = input;
				formulafield.fieldSettings = { functionConfig: result };
				self.SelectedFields.push(self.setupField(formulafield));
			}
			self.clearFormulaField();
			self.selectedFunction(null);
			self.isFunctionField(false);
		});		
	}

	var _formulaDateFormat = "";
	var _originalFieldFormat = "";
	self.editFormulaField = function (field, asCopy) {
		if (field.formulaType === 'sql' && !self.hasAdvancedCustomFields()) {
			toastr.error('You do not have permission to change advanced Custom Fields');
			return;
		}
		var customSql = field.customSqlField;
		if (field.sharedCustomFieldId() > 0 && asCopy === true) {
			var shared = _.find(self.sharedCustomFields(), { id: field.sharedCustomFieldId() });
			if (shared) customSql = JSON.parse(shared.fieldSettings || '{}').customSqlField || customSql;
		}
		else if (field.sharedCustomFieldId() > 0) {
			bootbox.confirm({
				title: 'Shared Custom Field',
				message: 'This Custom Field is shared across reports and cannot be edited here. Would you like to create a copy for this report?',
				buttons: { cancel: { label: 'Cancel' }, confirm: { label: 'Create Copy' } },
				callback: function (ok) {
					if (!ok) return;
					self.loadSharedCustomFields().done(function () { self.editFormulaField(field, true); });
				}
			});
			return;
		}
		if (field.fieldSettings && field.fieldSettings.functionConfig && Object.keys(field.fieldSettings.functionConfig).length > 0) {
			self.designFunctionField();
			self.functionExpression(field.fieldSettings.functionConfig.input || '');
			self.isFunctionField(true);
		}
		else {
			self.isFormulaField(true);
		}

		self.formulaType(field.formulaType);
		self.formulaFieldLabel(field.fieldName);
		self.formulaDataFormat(field.fieldFormat());
		_originalFieldFormat = field.fieldFormat();
		_formulaDateFormat = ['Days', 'Hours', 'Minutes', 'Seconds'].includes(field.fieldFormat()) ? field.fieldFormat() : "";
		self.formulaDecimalPlaces(field.decimalPlaces());
		self.formulaFields([]);
		self.CustomChooseFields([]);
		if (field.formulaItems().length > 0) {
			var uniqueTableIds = _.uniq(_.map(field.formulaItems(), function (x) { return x.tableId(); })).filter(function (id) { return id > 0; }); // Ensure tableId > 0
			var tableMatches = _.filter(self.Tables(), function (t) { return _.includes(uniqueTableIds, t.tableId); });
			var loadPromises = [];
			for (let match of tableMatches) {
				var loadPromise = self.loadTableFields(match).done(function (x) {
					self.CustomChooseFields.push(...self.ChooseFields());
				});
				loadPromises.push(loadPromise);
			}
			$.when.apply($, loadPromises).done(function () {
				var formulaItems = field.formulaItems();
				_.forEach(formulaItems, function (e) {
					var fieldMatch = _.find(self.CustomChooseFields(), function (m) { return m.fieldId == e.fieldId() });
					if (fieldMatch) {
						fieldMatch.setupFormula = e;
						self.formulaFields.push(fieldMatch);
					}
					else if (e.fieldId() === 0) { // Check if id is 0
						var field = self.getEmptyFormulaField();
						var fieldMatch = self.setupField(Object.assign({}, field));
						fieldMatch.setupFormula = e; // Assign setupFormula
						self.formulaFields.push(fieldMatch);
					}
				});
			});
		}

		if (self.formulaType() == 'sql') {
			self.customSqlField.fromJs(customSql);
		}
		const index = self.SelectedFields.indexOf(field);
		self._editIndex = index;
		self.currentFormulaField(field);
	}

	self.saveFormulaField = function () {
		if (self.formulaType() != 'sql' && self.formulaFields().length == 0) {
			toastr.error('Please select some items for the Custom Field');
			return;
		}

		if (self.formulaType() == 'sql') {
			if (!self.customSqlField.operationReady()) {
				toastr.error('Please select a Data Operation for the Custom Field');
				return;
			}
			if (!self.customSqlField.validateConditions()) {
				toastr.error(self.customSqlField.layout() === 'conditions' ? 'Please complete each condition for the Custom Field' : 'Please complete the values for the Custom Field');
				return;
			}
			if (self.customSqlField.fieldMissing() || self.customSqlField.valueMissing()) {
				self.customSqlField.showErrors(true);
				toastr.error(self.customSqlField.fieldMissing() ? 'Please select the Data Field to use' : 'Please provide the value to use');
				return;
			}
			var sql = self.customSqlField.generateSQL();
			if (!sql) {
				toastr.error('Please build an expression for the Custom Field');
				return;
			}
		}

		var invalidFields = _.filter(self.formulaFields(), function (e) {
			return e.fieldId === 0 && e.dynamicTableId != null && e.dynamicTableId !== 0;
		});
		if (invalidFields.length > 0) {
			var fieldNames = invalidFields.map(f => f.fieldName).join(', ');
			toastr.error(`Fields with dynamicField cannot be added: ${fieldNames}. Please remove them.`);
			return;
		}
		if (!self.validateReport(true)) {
			toastr.error("Please correct validation issues");
			return;
		}
		if (self.joinIds() != null) {
			const joinIds = self.joinIds();
			const isJoinRequiredButMissing = joinIds && joinIds.size > 0 ? !joinIds.has(ko.unwrap(self.customSqlField.selectedFieldTableId)) && ko.unwrap(self.customSqlField.selectedFieldTableId) : false;
			if (isJoinRequiredButMissing) {
				toastr.error(`Cannot use table as joins do not exist ${self.customSqlField.selectedField()}`);
				return;
			}
		}
		_.forEach(self.formulaFields(), function (e) {
			e.tableId = e.tableId;
		});
		let field = self.currentFormulaField();
		if (field!=null && field !=undefined) {
			field.fieldName = self.formulaFieldLabel();
			if (ko.isObservable(field.selectedFieldName)) {
				field.selectedFieldName(field.tableName + " > " + field.fieldName);
			}
			var _selectableFormats = ['String', 'Integer', 'Decimal', 'Currency', 'Days', 'Hours', 'Minutes', 'Seconds'];
			var _formatToSave = (_originalFieldFormat && !_selectableFormats.includes(_originalFieldFormat))
				? _originalFieldFormat
				: self.formulaDataFormat();
			field.fieldFormat(_formatToSave);
			_originalFieldFormat = "";
			field.decimalPlaces(self.formulaDecimalPlaces());
			self.refreshFormulaAggregates(field);
			field.formulaType = self.formulaType();
			var formulaItems = [];
			_.forEach(self.formulaFields() || [], function (e) {
				formulaItems.push(new formulaFieldViewModel({
					tableId: e.tableId,
					fieldId: e.fieldId || 0,
					isParenthesesStart: e.setupFormula ? e.setupFormula.isParenthesesStart() : e.isParenthesesStart,
					isParenthesesEnd: e.setupFormula ? e.setupFormula.isParenthesesEnd() : e.isParenthesesEnd,
					formulaOperation: e.setupFormula ? e.setupFormula.formulaOperation() : e.formulaOperation,
					constantValue: e.setupFormula ? e.setupFormula.constantValue() : e.constantValue,
					parameterId: e.setupFormula ? e.setupFormula.parameterId() : e.parameterId
				}));
			});
			field.formulaItems = ko.observableArray(formulaItems);
			field.customSqlField = self.formulaType() == 'sql' ? self.customSqlField.toJSON() : {}; 
			field.sharedCustomFieldId(0);
			setFieldFilters(field);
			self.SelectedFields.valueHasMutated();
			self.currentFormulaField(null);
			self._editIndex = null;
		} else {
			field = self.getEmptyFormulaField();
			setFieldFilters(field);
			self.SelectedFields.push(self.setupField(field));
		}
		self.clearFormulaField();
		self.isFormulaField(false);
	};
	self.duplicateFormulaField = function (field) {
		if (!field) {
			toastr.error("No formula field selected");
			return;
		}
		var copyfield = ko.toJS(field);
		copyfield.aggregateFunction = copyfield.selectedAggregate;
		copyfield.fieldSettings = {
			dateFormat: copyfield.dateFormat,
			customDateFormat: copyfield.customDateFormat,
			currencyFormat: copyfield.currencyFormat,
			fieldLabel2: copyfield.fieldLabel2,
			drillDataFormat: copyfield.drillDataFormat,
			seriesType: copyfield.seriesType,
			formulaType: copyfield.formulaType,
			functionConfig: copyfield.functionConfig,
			customSqlField: copyfield.customSqlField,
			sharedCustomFieldId: ko.unwrap(copyfield.sharedCustomFieldId),
			sharedFormat: copyfield.sharedFormat,
			outerGroup: copyfield.outerGroup,
			totalRowAggregate: copyfield.totalRowAggregate
		};
		copyfield.fieldName = "Copy - " + copyfield.fieldName;
		var duplicatedField = self.setupField(copyfield);
		self.SelectedFields.push(duplicatedField);
		toastr.success("Formula field duplicated successfully!");
	};
	function setFieldFilters(field) {
		const isNumericOrDate = isNumericOrDateField(field.fieldFormat);
		field.fieldType = isNumericOrDate ? "Int" : field.fieldType;
		field.fieldFilter = isNumericOrDate
			? ['=', '>', '<', '>=', '<=', 'not equal', 'is blank', 'is not blank']
			: ['=', 'in', 'not in', 'like', 'not like', 'not equal', 'is blank', 'is not blank'];
	}
	function isNumericOrDateField(fieldFormat) {
		const numericFormats = ['Integer', 'Decimal', 'Currency'];
		return numericFormats.includes(fieldFormat) || self.formulaOnlyHasDateFields();
	}
	self.showFormulaOperation = function (c) {
		var l = self.formulaFields().length;
		if (l <= 1 || c == l - 1) return false;
		if (self.formulaFields()[c + 1].setupFormula.isParenthesesEnd() || self.formulaFields()[c].setupFormula.isParenthesesStart()) return false;

		return true;
	};

	self.isConstantOperation = function (c) {
		var l = self.formulaFields().length;
		if (l <= 1 || c == l - 1 || c == l) return false;
		return self.formulaFields()[c + 1].setupFormula.isConstantValue();
	};

	self.addFormulaParentheses = function () {
		if (self.formulaFields().length <= 0) return;
		if (self.formulaFields()[0].setupFormula.isParenthesesStart() && self.formulaFields()[self.formulaFields().length - 1].setupFormula.isParenthesesEnd()) return;

		var field = self.getEmptyFormulaField();

		var startparan = self.setupField(Object.assign({}, field));
		var endparan = self.setupField(Object.assign({}, field));

		startparan.setupFormula.isParenthesesStart(true);
		endparan.setupFormula.isParenthesesEnd(true);

		self.formulaFields.splice(0, 0, startparan);
		self.formulaFields.push(endparan);
	};

	self.addFormulaConstantValue = function () {
		var field = self.getEmptyFormulaField();

		var constval = self.setupField(Object.assign({}, field));
		constval.setupFormula.isConstantValue(true);
		self.formulaFields.push(constval);
	};

	self.addFormulaDateToday = function () {
		var field = self.getEmptyFormulaField();

		var constval = self.setupField(Object.assign({}, field));
		constval.setupFormula.isConstantValue(true);
		constval.setupFormula.constantValue('|Today|');
		self.formulaFields.push(constval);
	};

	self.isFieldValidForYAxis = function (i, fieldType, aggregate) {
		return self.ReportType() == 'Map' || self.ReportType()=='HeatMap' || !(i > 0 && (self.ReportType() == 'Treemap'
			|| (["Int", "Integer", "Double", "Decimal", "Money"].indexOf(fieldType) < 0 && aggregate != 'Count' && aggregate != 'Count Distinct')
			|| ["Only in Detail", "Pivot"].indexOf(aggregate) > 0))
	};
	self.IsPivotFieldLastColumn = function (i, aggregate) {
		return i === self.SelectedFields().length - 1 && aggregate === 'Pivot';
	};
	self.IsDynamicFieldFirstColumn = function (i) {
		const selectedFields = self.SelectedFields();
		if (!selectedFields || selectedFields.length === 0) return false;
		const field = selectedFields[0];
		return i === 0 && field?.fieldId === 0 && field?.dynamicTableId != null;
	};
	self.IsAllDynamicFieldSelected = function () {
		const selectedFields = self.SelectedFields();
		if (!Array.isArray(selectedFields) || selectedFields.length === 0) return false;
		return selectedFields.every(field => field?.fieldId === 0 && field?.dynamicTableId != null);
	};
	self.chartTypes = ["List", "Summary", "Single", "Pivot", "Html", "Matrix"];
	self.isChart = ko.computed(function () {
		return self.chartTypes.indexOf(self.ReportType()) < 0;
	});

	// ── Matrix report: fields dragged into Rows, Columns and Values; the server returns the row x column matrix ──
	var matrixRollUpAggregates = ['Sum', 'Count', 'Max', 'Min'];
	var isGroupAggregate = function (agg) { return !!agg && agg.indexOf('Group') === 0 && agg !== 'Group in Detail'; };
	self.matrixRows = ko.observableArray([]);
	self.matrixColumns = ko.observableArray([]);
	self.matrixValues = ko.observableArray([]);
	self.matrixAvailable = ko.observableArray([]);
	self.matrixResult = ko.observable(null);
	self.matrixMessage = ko.observable('');
	self.matrixCollapsed = ko.observable({});
	self.matrixSort = ko.observable(null);
	self.showMatrixFields = ko.observable(false);
	self.matrixReady = ko.observable(false);
	self.matrixOptions = {
		rowSubtotals: ko.observable(true),
		columnSubtotals: ko.observable(true),
		rowGrandTotal: ko.observable(true),
		columnGrandTotal: ko.observable(true),
		allowRearrange: ko.observable(true)
	};
	self._matrixSaved = null;

	self.isMatrix = ko.pureComputed(function () { return self.ReportType() == 'Matrix'; });

	self.matrixValueAggregates = function (field) {
		var aggs = _.filter(field.fieldAggregate || [], function (a) {
			return !isGroupAggregate(a) && ['Only in Detail', 'Do Not Display', 'Pivot', 'Csv', 'Outer Group'].indexOf(a) < 0;
		});
		// Min and Max work on text and dates too (first and last value)
		return _.uniq(aggs.concat(['Min', 'Max']));
	};
	self.matrixGroupAggregates = function (field) {
		var groups = _.filter(field.fieldAggregate || [], isGroupAggregate);
		return groups.length ? groups : ['Group'];
	};

	// Group functions sent for a field; level = { rows, cols } runs a subtotal level with fewer group fields
	self.matrixGroupFunc = function (field, level) {
		if (!self.isMatrix()) return field.selectedAggregate();
		var role = field.matrixRole ? field.matrixRole() : '';
		if (!role) return 'Do Not Display';
		if (level && role !== 'value') {
			var zone = role === 'row' ? self.matrixRows() : self.matrixColumns();
			var keep = role === 'row' ? level.rows : level.cols;
			if (zone.indexOf(field) >= keep) return 'Do Not Display';
		}
		return field.selectedAggregate();
	};

	self.syncMatrixZones = function () {
		var fields = _.uniq(self.SelectedFields());
		var byRole = function (role) { return _.filter(fields, function (x) { return x.matrixRole && x.matrixRole() === role; }); };
		self.matrixRows(byRole('row'));
		self.matrixColumns(byRole('column'));
		self.matrixValues(byRole('value'));
		self.matrixAvailable(_.filter(fields, function (x) { return !x.matrixRole || !x.matrixRole(); }));
	};

	// First time a report becomes a Matrix: groups go to Rows (the second to Columns), aggregates to Values
	self.autoAssignMatrix = function () {
		var fields = self.SelectedFields();
		if (_.some(fields, function (x) { return x.matrixRole && x.matrixRole(); })) return;
		var groups = 0;
		_.forEach(fields, function (x) {
			var agg = x.selectedAggregate();
			if (isGroupAggregate(agg)) { x.matrixRole(groups === 1 ? 'column' : 'row'); groups++; }
			else if (agg && self.matrixValueAggregates(x).indexOf(agg) >= 0) x.matrixRole('value');
			else x.matrixRole('');
		});
	};

	// Query order is rows, then columns, then values; unplaced fields go last and are not queried
	self.applyMatrixOrder = function () {
		var ordered = _.uniq(self.matrixRows().concat(self.matrixColumns(), self.matrixValues(), self.matrixAvailable()));
		var others = _.filter(self.SelectedFields(), function (x) { return ordered.indexOf(x) < 0; });
		self.SelectedFields(ordered.concat(others));
	};

	self.matrixFieldMoved = function () {
		var setRole = function (list, role) {
			_.forEach(list, function (x) {
				x.matrixRole(role);
				var agg = x.selectedAggregate();
				if ((role === 'row' || role === 'column') && !isGroupAggregate(agg)) x.selectedAggregate('Group');
				if (role === 'value' && self.matrixValueAggregates(x).indexOf(agg) < 0) {
					x.selectedAggregate(self.matrixValueAggregates(x).indexOf('Sum') >= 0 && ['Int', 'Money', 'Double', 'Decimal', 'Numeric', 'Integer'].indexOf(x.fieldType) >= 0 ? 'Sum' : 'Count');
				}
			});
		};
		setRole(self.matrixRows(), 'row');
		setRole(self.matrixColumns(), 'column');
		setRole(self.matrixValues(), 'value');
		setRole(self.matrixAvailable(), '');
		self.applyMatrixOrder();
		self.matrixRefresh();
	};

	self.matrixUnplace = function (field) {
		self.matrixRows.remove(field);
		self.matrixColumns.remove(field);
		self.matrixValues.remove(field);
		if (self.matrixAvailable.indexOf(field) < 0) self.matrixAvailable.push(field);
		self.matrixFieldMoved();
	};

	self.matrixRefresh = function () {
		self.matrixSort(null);
		if (self.isModalOpen() && !self.activeDesign()) return;
		if (!(self.ReportMode() == 'execute' || self.ReportMode() == 'dashboard' || self.ReportMode() == 'linked' || self.activeDesign())) return;
		var keepSave = self.SaveReport();
		self.SaveReport(false);
		if (self.activeDesign()) self.activeDesignRunning = true;
		var run = self.RunReport(false, true, self.ReportMode() == 'dashboard');
		var restore = function () { self.SaveReport(keepSave); };
		if (run && run.always) run.always(restore); else restore();
	};

	var matrixLayout = function () {
		var layout = _.map(self.SelectedFields(), function (x) { return { field: x, role: x.matrixRole(), agg: x.selectedAggregate() }; });
		layout.options = ko.toJS(self.matrixOptions);
		return layout;
	};
	var matrixLayoutKey = function (layout) {
		return JSON.stringify([_.map(layout, function (s) { return [s.role, s.agg]; }), layout.options]);
	};
	self.matrixLayoutChanged = ko.observable(false);
	self.updateMatrixLayoutChanged = function () {
		self.matrixLayoutChanged(!!self._matrixSaved && matrixLayoutKey(self._matrixSaved) !== matrixLayoutKey(matrixLayout()));
	};
	_.forEach(self.matrixOptions, function (o) { o.subscribe(function () { self.updateMatrixLayoutChanged(); }); });
	// Each user can keep their own layout (stored per user like their filters); editors change the report's in the designer
	self.usingUserLayout = ko.observable(false);
	var matrixFieldKey = function (field, counts) {
		if (!field._matrixKey) field._matrixKey = field.fieldId + '|' + (counts[field.fieldId] = (counts[field.fieldId] || 0) + 1);
		return field._matrixKey;
	};
	var saveUserSettings = function (settings) {
		return ajaxcall({
			url: options.apiUrl.replace('CallReportApi', 'CallPostReportApi'),
			type: 'POST',
			data: JSON.stringify({
				method: '/ReportApi/SaveReportUserSettings',
				model: JSON.stringify({ reportId: self.ReportID(), settings: settings, adminMode: self.adminMode() })
			})
		});
	};
	self.applyUserMatrixLayout = function (userSettings) {
		self.usingUserLayout(false);
		var counts = {};
		_.forEach(self.SelectedFields(), function (x) { delete x._matrixKey; matrixFieldKey(x, counts); });
		var saved = null;
		try { saved = userSettings ? JSON.parse(userSettings) : null; } catch (e) { saved = null; }
		var m = saved && saved.matrix;
		if (!m || !m.fields) return;
		_.forEach(self.SelectedFields(), function (x) {
			var s = m.fields[x._matrixKey];
			if (!s) return;
			x.matrixRole(s.role || '');
			if (s.agg) x.selectedAggregate(s.agg);
		});
		_.forEach(m.options || {}, function (v, k) { if (self.matrixOptions[k] && k !== 'allowRearrange') self.matrixOptions[k](v); });
		var order = m.order || [];
		self.SelectedFields(_.sortBy(self.SelectedFields(), function (x) { var i = order.indexOf(x._matrixKey); return i < 0 ? 9999 : i; }));
		self.syncMatrixZones();
		self.usingUserLayout(true);
	};
	self.saveMyMatrixLayout = function () {
		var counts = {}, fields = {};
		_.forEach(self.SelectedFields(), function (x) { fields[matrixFieldKey(x, counts)] = { role: x.matrixRole(), agg: x.selectedAggregate() }; });
		var settings = JSON.stringify({ matrix: { fields: fields, order: _.map(self.SelectedFields(), '_matrixKey'), options: ko.toJS(self.matrixOptions) } });
		saveUserSettings(settings).done(function () {
			self._matrixSaved = matrixLayout();
			self.matrixLayoutChanged(false);
			self.usingUserLayout(true);
			toastr.success('Your layout is saved');
		});
	};
	self.useReportMatrixLayout = function () {
		saveUserSettings('').done(function () {
			self._skipPopulateReportRun = true;
			self.LoadReport(self.ReportID(), true, '').always(function () {
				self._skipPopulateReportRun = false;
			}).done(function () {
				self.ExecuteReport();
			});
		});
	};
	self.resetMatrixLayout = function () {
		if (!self._matrixSaved) return;
		var order = _.map(self._matrixSaved, 'field');
		_.forEach(self._matrixSaved, function (s) { s.field.matrixRole(s.role); s.field.selectedAggregate(s.agg); });
		_.forEach(self._matrixSaved.options || {}, function (v, k) { if (self.matrixOptions[k]) self.matrixOptions[k](v); });
		self.SelectedFields(order.concat(_.filter(self.SelectedFields(), function (x) { return order.indexOf(x) < 0; })));
		self.syncMatrixZones();
		self.matrixRefresh();
	};

	self.SelectedFields.subscribe(function () { if (self.isMatrix()) self.syncMatrixZones(); });
	self.ReportType.subscribe(function (type) {
		if (type !== 'Matrix') return;
		self.autoAssignMatrix();
		self.syncMatrixZones();
		self.applyMatrixOrder();
	});

	self.ExecuteMatrixQuery = function (reportSql, connectKey) {
		var rows = self.matrixRows().length, cols = self.matrixColumns().length;
		var values = self.matrixValues();
		self.ReportResult().HasError(false);
		self.matrixMessage('');
		self.matrixReady(false);
		if (!values.length) {
			self.matrixResult(null);
			self.matrixMessage('Drag a field into Values to see the matrix.');
			self.matrixReady(true);
			return $.Deferred().resolve().promise();
		}
		var aggregates = _.map(values, function (x) { return x.selectedAggregate(); });
		var needsLevels = _.some(aggregates, function (a) { return matrixRollUpAggregates.indexOf(a) < 0; });
		var levels = [];
		var levelCalls = [];
		if (needsLevels) {
			for (var r = 0; r <= rows; r++) {
				for (var c = 0; c <= cols; c++) {
					if (r === rows && c === cols) continue;
					(function (level) {
						levelCalls.push(ajaxcall({
							url: options.runReportApiUrl,
							type: "POST",
							data: JSON.stringify({
								method: "/ReportApi/RunReport",
								SaveReport: false,
								ReportJson: JSON.stringify(self.BuildReportData([], false, 0, level)),
								adminMode: self.adminMode(),
								applyClientInAdmin: self.appSettings.useClientIdInAdmin,
								userIdForFilter: self.userIdForFilter,
								SubTotalMode: false
							}),
							noBlocking: true
						}).done(function (result) {
							if (result.d) { result = result.d; }
							if (result.result) { result = result.result; }
							levels.push({ rows: level.rows, cols: level.cols, sql: result.sql });
						}));
					})({ rows: r, cols: c });
				}
			}
		}
		var noBlocking = self.ReportMode() == 'dashboard' || self.activeDesign() || self.ReportMode() == 'subreport';
		return $.when.apply($, levelCalls).then(function () {
			return ajaxcall({
				url: (options.execReportUrl || '').replace(/RunReport(\?.*)?$/, 'RunMatrixReport$1'),
				type: "POST",
				data: JSON.stringify({
					reportSql: reportSql,
					connectKey: connectKey,
					rowCount: rows,
					colCount: cols,
					valueAggregates: aggregates,
					levels: levels,
					adminmode: self.adminMode()
				}),
				noBlocking: noBlocking
			}).always(function () {
				self.matrixReady(true);
				self.activeDesignRunning = false;
			}).done(function (result) {
				if (result.d) { result = result.d; }
				if (result.HasError) {
					self.ReportResult().HasError(true);
					self.ReportResult().Exception(result.Exception);
					self.matrixResult(null);
					return;
				}
				self.ReportResult().ReportSql(formatReportCode(result.ReportSql));
				self.matrixCollapsed({});
				self.matrixMessage(result.Message || '');
				self.matrixResult(result);
				self.pager.pages(1);
				self.pager.currentPage(1);
				var countLeaves = function (n) { return !n ? 0 : (n.Children && n.Children.length ? _.sumBy(n.Children, countLeaves) : 1); };
				self.pager.totalRecords(result.Rows && result.Rows.Children ? _.sumBy(result.Rows.Children, countLeaves) : 0);
				if (!self._matrixSaved) self._matrixSaved = matrixLayout();
				self.updateMatrixLayoutChanged();
			});
		});
	};

	self.formatMatrixValue = function (valueIndex, value) {
		if (value === null || value === undefined) return '';
		if (typeof value !== 'number') return value;
		var field = self.matrixValues()[valueIndex];
		var ff = field && field.fieldFormat ? field.fieldFormat() : '';
		var dp = field && field.decimalPlaces ? field.decimalPlaces() : null;
		var agg = field ? field.selectedAggregate() : '';
		var text;
		if (self.decimalFormatTypes.indexOf(ff) >= 0) text = self.formatNumber(value, dp);
		else if (agg === 'Count' || agg === 'Count Distinct' || Number.isInteger(value)) text = value.toLocaleString();
		else text = self.formatNumber(value, dp !== null && dp !== '' && dp !== undefined ? dp : 2);
		if (ff === 'Percentage') text += '%';
		if (ff === 'Currency') {
			var symbol = field.currencyFormat ? field.currencyFormat() : '';
			text = (['€', '£', '₹', 'Rs'].indexOf(symbol) >= 0 ? symbol : '$') + text;
		}
		return text;
	};

	// bumped when field options are saved, since fieldConditionVal is a plain array
	self.matrixFormatVersion = ko.observable(0);
	self.matrixConditionStyle = function (field, value) {
		var conditions = field && field.fieldConditionVal && field.fieldConditionVal.length ? field.fieldConditionVal : [];
		var s = {};
		var isNum = value !== null && value !== undefined && value !== '' && !isNaN(value);
		var num = isNum ? parseFloat(value) : null;
		var text = value === null || value === undefined ? '' : String(value);
		_.forEach(conditions, function (c) {
			var a = parseFloat(c.value), b = parseFloat(c.value2), hit = false;
			var list = typeof c.value === 'string' ? _.map(c.value.split(','), _.trim) : [String(c.value)];
			switch (c.operator) {
				case '=': hit = isNum && !isNaN(a) ? num === a : text == c.value; break;
				case 'not equal': hit = isNum && !isNaN(a) ? num !== a : text != c.value; break;
				case 'in': hit = list.indexOf(text) >= 0; break;
				case 'not in': hit = list.indexOf(text) < 0; break;
				case 'all': hit = true; break;
				case 'like': hit = !isNum && text.indexOf(c.value) >= 0; break;
				case 'not like': hit = !isNum && text.indexOf(c.value) < 0; break;
				case 'is blank': hit = text === ''; break;
				case 'is not blank': hit = text !== ''; break;
				case '>': hit = isNum && num > a; break;
				case '<': hit = isNum && num < a; break;
				case '>=': hit = isNum && num >= a; break;
				case '<=': hit = isNum && num <= a; break;
				case 'between': hit = isNum && num >= a && num <= b; break;
			}
			if (hit) {
				if (c.backColor) s.backgroundColor = c.backColor;
				if (c.fontColor) s.color = c.fontColor;
				if (c.fontBold) s.fontWeight = 'bold';
			}
		});
		return s;
	};

	self.toggleMatrixRow = function (row) {
		var collapsed = _.clone(self.matrixCollapsed());
		if (collapsed[row.id]) delete collapsed[row.id]; else collapsed[row.id] = true;
		self.matrixCollapsed(collapsed);
	};
	self.matrixExpandAll = function (expand) {
		var collapsed = {};
		var walk = function (node) {
			if (node.Children && node.Children.length) {
				if (!expand && node.Depth > 0) collapsed[node.Id] = true;
				_.forEach(node.Children, walk);
			}
		};
		var result = self.matrixResult();
		if (result && !expand) walk(result.Rows);
		self.matrixCollapsed(collapsed);
	};
	self.sortMatrixByLabel = function () {
		var current = self.matrixSort();
		self.matrixSort({ byLabel: true, desc: !!(current && current.byLabel && !current.desc) });
	};
	self.sortMatrixBy = function (header) {
		if (!header.sortable) return;
		var current = self.matrixSort();
		var desc = current && current.colId === header.colId && current.valueIndex === header.valueIndex ? !current.desc : true;
		self.matrixSort({ colId: header.colId, valueIndex: header.valueIndex, desc: desc });
	};

	// Header rows and body rows for the table
	// expandAll: ignore collapsed rows (used by exports)
	self.buildMatrixView = function (expandAll) {
		var result = self.matrixResult();
		if (!result || !result.Rows) return null;
		var valueCount = Math.max(1, (result.ValueFields || []).length);
		var colDepth = (result.ColumnFields || []).length;
		var rowDepth = (result.RowFields || []).length;
		var sort = self.matrixSort();
		var collapsed = expandAll ? {} : self.matrixCollapsed();
		var rowFields = self.matrixRows(), colFields = self.matrixColumns(), valueFields = self.matrixValues();
		self.matrixFormatVersion();
		var fieldLabel = function (field, fallback) { return field ? (field.fieldLabel() || field.fieldName) : (fallback || ''); };
		// one value field: its name would repeat under every column, so the column headers carry the sort instead
		var showValueRow = valueCount > 1 || colDepth === 0;

		// Report Settings (header and row styles) first, then each field's own options on top
		var tableHeader = (function () {
			var h = self.headerStyle, s = {};
			if (h.fontColor()) s.color = h.fontColor();
			if (h.backColor()) s.backgroundColor = h.backColor();
			if (h.bold()) s.fontWeight = 'bold';
			if (h.align() && h.align() !== 'Auto') s.textAlign = h.align().toLowerCase();
			if (self.headerBorderCss()) s.border = self.headerBorderCss();
			return s;
		})();
		var rowBorder = self.rowBorderCss();
		var rowAlign = self.rowAlign() && self.rowAlign() !== 'Auto' ? self.rowAlign().toLowerCase() : '';
		var tableRow = function (rowIndex) {
			var s = {};
			if (rowIndex < 0) return s;
			var alt = rowIndex % 2 === 1;
			var back = (alt && self.altRowBackColor()) || self.rowBackColor();
			var font = (alt && self.altRowFontColor()) || self.rowFontColor();
			if (back) s.backgroundColor = back;
			if (font) s.color = font;
			if (rowAlign) s.textAlign = rowAlign;
			if (rowBorder) s.border = rowBorder;
			return s;
		};
		var styleOf = function (field, header, rowIndex) {
			var s = header ? _.clone(tableHeader) : tableRow(rowIndex || 0);
			if (!field) return s;
			var color = header ? field.headerFontColor && field.headerFontColor() : field.fontColor && field.fontColor();
			var back = header ? field.headerBackColor && field.headerBackColor() : field.backColor && field.backColor();
			var bold = header ? field.headerFontBold && field.headerFontBold() : field.fontBold && field.fontBold();
			if (color) s.color = color;
			if (back) s.backgroundColor = back;
			if (bold) s.fontWeight = 'bold';
			var align = !header && field.fieldAlign ? field.fieldAlign() : '';
			if (align && align !== 'Auto') s.textAlign = align.toLowerCase();
			return s;
		};
		var sortIcon = function (colId, vi) {
			return sort && !sort.byLabel && sort.colId === colId && sort.valueIndex === vi ? (sort.desc ? 'fa-sort-desc' : 'fa-sort-asc') : '';
		};

		// Display columns: data columns, each group followed by its total, then the grand total
		var opts = ko.toJS(self.matrixOptions);
		var showColTotal = function (node) { return node.Depth > 0 ? opts.columnSubtotals : opts.columnGrandTotal; };
		var displayCols = [];
		var walkCols = function (node) {
			if (!node.Children || !node.Children.length) { displayCols.push({ node: node, isTotal: node.Depth < colDepth }); return; }
			_.forEach(node.Children, walkCols);
			if (showColTotal(node)) displayCols.push({ node: node, isTotal: true });
		};
		walkCols(result.Columns);

		var countDisplay = function (node) {
			if (!node.Children || !node.Children.length) return 1;
			return _.sumBy(node.Children, countDisplay) + (showColTotal(node) ? 1 : 0);
		};
		var headerRows = [];
		for (var i = 0; i < colDepth; i++) headerRows.push([]);
		var headerCell = function (label, colspan, rowspan, isTotal, colId, depth) {
			return {
				label: label, colspan: colspan, rowspan: rowspan, isTotal: isTotal,
				colId: colId, valueIndex: 0, sortable: true, sortIcon: sortIcon(colId, 0),
				style: styleOf(colFields[depth - 1], true)
			};
		};
		var emit = function (node) {
			var d = node.Depth;
			if (!node.Children || !node.Children.length) {
				headerRows[d - 1].push(headerCell(node.Label, valueCount, 1, false, node.Id, d));
				return;
			}
			var group = headerCell(node.Label, (countDisplay(node) - (showColTotal(node) ? 1 : 0)) * valueCount, 1, false, node.Id, d);
			group.sortable = false;
			group.sortIcon = '';
			headerRows[d - 1].push(group);
			_.forEach(node.Children, emit);
			if (showColTotal(node)) headerRows[d - 1].push(headerCell(node.Label + ' Total', valueCount, colDepth - d + 1, true, node.Id, d));
		};
		if (colDepth > 0) {
			_.forEach(result.Columns.Children, emit);
			if (opts.columnGrandTotal) headerRows[0].push(_.assign(headerCell('Total', valueCount, colDepth, true, result.Columns.Id, 1), { isGrandTotal: true }));
		}
		// sorting from a column header is only offered when it maps to one value column
		if (showValueRow) _.forEach(headerRows, function (row) { _.forEach(row, function (h) { h.sortable = false; h.sortIcon = ''; }); });

		var valueHeaders = [];
		if (showValueRow) {
			_.forEach(displayCols, function (col) {
				_.forEach(result.ValueFields.length ? result.ValueFields : [''], function (name, vi) {
					valueHeaders.push({ label: fieldLabel(valueFields[vi], name), colId: col.node.Id, valueIndex: vi, isTotal: col.isTotal, sortable: true, sortIcon: sortIcon(col.node.Id, vi), style: styleOf(valueFields[vi], true) });
				});
			});
		}

		var cellValue = function (node, colId, vi) {
			var cell = node.Cells ? node.Cells[colId] : null;
			return cell ? cell[vi] : null;
		};
		var bodyRows = [];
		var walkRows = function (node) {
			var children = node.Children || [];
			if (sort && children.length) {
				children = _.sortBy(children.slice(), function (child) {
					if (sort.byLabel) return (child.Label || '').toLowerCase();
					var v = cellValue(child, sort.colId, sort.valueIndex);
					return v === null || v === undefined ? (sort.desc ? -Infinity : Infinity) : v;
				});
				if (sort.desc) children.reverse();
			}
			_.forEach(children, function (child) {
				var hasChildren = child.Children && child.Children.length > 0;
				var rowIndex = bodyRows.length;
				bodyRows.push({
					id: child.Id,
					label: child.Label,
					depth: child.Depth,
					hasChildren: hasChildren,
					collapsed: !!collapsed[child.Id],
					isSubtotal: hasChildren,
					isGrandTotal: false,
					labelStyle: styleOf(rowFields[child.Depth - 1], false, rowIndex),
					cells: _.flatMap(displayCols, function (col) {
						return _.map(_.range(valueCount), function (vi) {
							var raw = cellValue(child, col.node.Id, vi);
							var style = styleOf(valueFields[vi], false, rowIndex);
							// rules apply to the data cells, not subtotals or totals
							if (!hasChildren && !col.isTotal) _.assign(style, self.matrixConditionStyle(valueFields[vi], raw));
							var hide = hasChildren && !opts.rowSubtotals;
							return { text: hide ? '' : self.formatMatrixValue(vi, raw), value: hide ? null : raw, isTotal: col.isTotal, style: style };
						});
					})
				});
				if (hasChildren && !collapsed[child.Id]) walkRows(child);
			});
		};
		walkRows(result.Rows);
		if (opts.rowGrandTotal) bodyRows.push({
			id: result.Rows.Id, label: 'Grand Total', depth: 0, hasChildren: false, collapsed: false, isSubtotal: false, isGrandTotal: true, labelStyle: {},
			cells: _.flatMap(displayCols, function (col) {
				return _.map(_.range(valueCount), function (vi) { var raw = cellValue(result.Rows, col.node.Id, vi); return { text: self.formatMatrixValue(vi, raw), value: raw, isTotal: true, style: styleOf(valueFields[vi], false, -1) }; });
			})
		});

		return {
			rowHeader: _.map(result.RowFields || [], function (name, i) { return fieldLabel(rowFields[i], name); }).join(' / '),
			// with one value field there's no value header row, so its label goes in the corner
			valueCaption: showValueRow ? '' : fieldLabel(valueFields[0], (result.ValueFields || [])[0]),
			rowHeaderStyle: styleOf(rowFields[0], true),
			rowHeaderSortIcon: sort && sort.byLabel ? (sort.desc ? 'fa-sort-desc' : 'fa-sort-asc') : '',
			headerRows: headerRows,
			valueHeaders: valueHeaders,
			showValueRow: showValueRow,
			headerRowCount: colDepth + (showValueRow ? 1 : 0),
			bodyRows: bodyRows,
			hasNestedRows: rowDepth > 1,
			valueCount: valueCount,
			rowFieldLabels: _.map(result.RowFields || [], function (name, i) { return fieldLabel(rowFields[i], name); })
		};
	};
	self.matrixView = ko.pureComputed(function () { return self.buildMatrixView(false); });

	// Excel number format matching formatMatrixValue
	self.matrixExcelFormat = function (valueIndex) {
		var field = self.matrixValues()[valueIndex];
		if (!field) return '#,##0.##';
		var ff = field.fieldFormat ? field.fieldFormat() : '';
		var dp = field.decimalPlaces ? field.decimalPlaces() : null;
		var agg = field.selectedAggregate();
		var places = dp !== null && dp !== '' && dp !== undefined ? parseInt(dp) : (agg === 'Count' || agg === 'Count Distinct' ? 0 : 2);
		var fmt = '#,##0' + (places > 0 ? '.' + '0'.repeat(places) : '');
		if (ff === 'Percentage') fmt += '"%"';
		if (ff === 'Currency') {
			var symbol = field.currencyFormat ? field.currencyFormat() : '';
			fmt = '"' + (['€', '£', '₹', 'Rs'].indexOf(symbol) >= 0 ? symbol : '$') + '"' + fmt;
		}
		return fmt;
	};

	// The table as plain data for the server to render as Excel, Word, PDF or CSV
	self.getMatrixExportModel = function (expandAll) {
		var view = self.buildMatrixView(expandAll);
		if (!view) return null;
		var cleanStyle = function (s) { return _.pick(s || {}, ['color', 'backgroundColor', 'fontWeight', 'textAlign']); };
		return {
			rowHeader: view.rowHeader,
			valueCaption: view.valueCaption,
			rowHeaderStyle: cleanStyle(view.rowHeaderStyle),
			headerRows: _.map(view.headerRows, function (row) {
				return _.map(row, function (h) { return { label: h.label, colspan: h.colspan, rowspan: h.rowspan, isTotal: h.isTotal, isGrandTotal: !!h.isGrandTotal, style: cleanStyle(h.style) }; });
			}),
			valueHeaders: view.showValueRow ? _.map(view.valueHeaders, function (h) { return { label: h.label, isTotal: h.isTotal, style: cleanStyle(h.style) }; }) : [],
			rows: _.map(view.bodyRows, function (r) {
				return {
					label: r.label, depth: r.depth, isSubtotal: r.isSubtotal, isGrandTotal: r.isGrandTotal, labelStyle: cleanStyle(r.labelStyle),
					cells: _.map(r.cells, function (c) { return { text: c.text, value: typeof c.value === 'number' ? c.value : null, isTotal: c.isTotal, style: cleanStyle(c.style) }; })
				};
			}),
			valueCount: view.valueCount,
			valueFormats: _.map(_.range(view.valueCount), self.matrixExcelFormat),
			valueAggregates: _.map(_.range(view.valueCount), function (vi) { var f = self.matrixValues()[vi]; return f ? f.selectedAggregate() : ''; }),
			rowFieldLabels: view.rowFieldLabels
		};
	};

	self.isFieldValidForSubGroup = function (i, fieldType) {
		if (i > 0) {
			if (["Int", "Double", "Money"].indexOf(fieldType) < 0) {
				return false;
			}
		}
		return true;
	};

	self.hasPivotColumn = ko.computed(function () {
		return _.find(self.SelectedFields(), function (x) { return x.selectedAggregate() == 'Pivot' }) != null;
	});

	self.canDrilldown = ko.computed(function () {
		return ["List", "Pivot", "Treemap", "Matrix"].indexOf(self.ReportType()) < 0 && !self.useStoredProc();
	});

	self.useRenderTable = ko.computed(function () {
		return (self.ReportType() == 'List' || self.ShowExpandOption() || (self.hasPivotColumn() && !self.appSettings.useAltPivot)) && self.subReports().length <= 0 && self.OuterGroupColumns().length <= 0;
	})

	self.dateFields = ko.computed(function () {
		return _.filter(self.SelectedFields(), function (x) { return x.fieldType == "DateTime"; });
	});
	self.TotalSeries = ko.observable(0);
	self.allSqlQueries = ko.observable("");

	self.canAddSeries = ko.computed(function () {
		var c1 = self.dateFields().length > 0 && ['Summary', 'Bar', 'Line', 'Single'].indexOf(self.ReportType()) >= 0 && self.SelectedFields().length > 0 && self.SelectedFields()[0].fieldType == 'DateTime';
		var c2 = _.filter(self.FilterGroups(), function (g) { return _.filter(g.Filters(), function (x) { return x.Operator() == 'range' && x.Value() && x.Value().indexOf('This') == 0; }).length > 0; }).length > 0;
		return c1 && c2;
	});

	self.canAddSeries.subscribe(function (newValue) {
		if (!newValue) {
			self.AdditionalSeries([]);
		}
	});

	self.AddSeries = function (e) {

		e = e || {};
		var field = ko.observable();

		if (e.Field) {
			field(self.FindField(e.Field().fieldId));
		} else {
			field(self.dateFields()[0]);
		}

		var range = ko.observableArray([]);
		function setRange(newValue) {

			if (newValue === 'This Year') {
				range(['Last Year', '2 Years ago', '3 Years ago', '4 Years ago', '5 Years ago']);
			} else if (newValue === 'This Year To Date') {
				range(['Last Year To Date', '2 Years ago To Date', '3 Years ago To Date']);
			} else if (newValue === 'This Month') {
				range(['Last Month', 'This Month Last Year', '2 Months ago', '3 Months ago', '4 Months ago', '5 Months ago', '6 Months ago', '12 Months ago']);
			} else if (newValue === 'This Week') {
				range(['Last Week', 'This Week Last Year', '2 Weeks ago', '3 Weeks ago', '4 Weeks ago', '5 Weeks ago']);
			} else {
				range([]);
			}
		}

		_.forEach(self.FilterGroups(), function (g) {

			_.forEach(g.Filters(), function (x) {

				if (x.Field().FieldId == field().FieldId) {
					setRange(x.Value());
					x.Value.subscribe(function (newValue) {
						setRange(newValue);
					});
					return false;
				}
			});
		});

		self.AdditionalSeries.push({
			Field: field,
			Operator: ko.observable('Range'),
			Value: ko.observable(e.Value),
			Range: range
		});
	};

	self.canMoveUp = function () {
		// can move up only if one item is selected and it's not at the top
		if (self.SelectFields().length == 1 && self.SelectedFields.indexOf(self.SelectFields()[0]) >= 1) {
			return true;
		}
		return false;
	};

	self.canMoveDown = function () {
		// can move up only if one item is selected and it's not at the top
		if (self.SelectFields().length == 1 && self.SelectedFields.indexOf(self.SelectFields()[0]) < self.SelectedFields().length - 1) {
			return true;
		}
		return false;
	};

	self.MoveUp = function () {
		if (!self.canMoveUp()) return;

		var item = self.SelectFields()[0];
		var i = self.SelectedFields.indexOf(item);
		if (i >= 1) {
			var array = self.SelectedFields();
			self.SelectedFields.splice(i - 1, 2, array[i], array[i - 1]);
		}
	};

	self.MoveDown = function () {
		if (!self.canMoveDown()) return;

		var item = self.SelectFields()[0];
		var i = self.SelectedFields.indexOf(item);
		var array = self.SelectedFields();
		if (i < array.length - 1) {
			self.SelectedFields.splice(i, 2, array[i + 1], array[i]);
		}
	};

	self.RemoveField = function (field) {
		var selectedTable = self.SelectedTable();
		var fieldTable = _.find(self.Tables(), { tableName: field.tableName });

		if (field.isFormulaField() || (selectedTable != null && fieldTable.tableId == selectedTable.tableId) || fieldTable == null) {
			self.SelectedFields.remove(field);
			self.RemoveInvalidFilters(self.FilterGroups());
		}
		else {
			self.ChooseFields([]);
			self.SelectedFields.remove(field);
			self.RemoveInvalidFilters(self.FilterGroups());
		}
	};

	self.RemoveSeries = function (series) {
		self.AdditionalSeries.remove(series);
		self.reportChanged();
	};

	self.FindField = function (fieldId) {
		return _.filter(self.SelectedFields(), function (x) { return x.fieldId == fieldId; })[0];
	};
	self.FindDynamicField = function (fieldSettings) {
		return _.filter(self.SelectedFields(), function (x) {
			return (x.dynamicTableId == fieldSettings.DynamicTableId && x.fieldName == fieldSettings.DynamicFieldName)
					||	(x.tableName == 'Custom' && fieldSettings.IsCustomField && x.fieldName == fieldSettings.CustomFieldName);
		})[0];
	};
	self.FindCustomField = function (fieldName) {
		return _.filter(self.SelectedFields(), function (x) {
			return (x.tableName == 'Custom' && x.fieldName == fieldName);
		})[0];
	};
	self._userInitiatedSave = false;
	self.savingReport = ko.observable(false);
	self.savingAndRunning = ko.observable(false);
	self.SaveWithoutRun = function () {
		self._userInitiatedSave = true;
		self.savingReport(true);
		self.RunReport(true);
	};

	self.SaveAndRunReport = function () {
		self.savingAndRunning(true);
		self.RunReport(false,false,false);
	};

	self.RemoveInvalidFilters = function (filtergroup, parent) {
		if (!parent) parent = self.FilterGroups()[0];
		var emptyGroups = [];
		_.forEach(filtergroup, function (g) {
			var emptyFilters = [];
			_.forEach(g.Filters(), function (x, i) {
				if (x && !x.Field()) {
					emptyFilters.push(x);
				}
				if (i == 0) self.RemoveInvalidFilters(g.FilterGroups(), g);
			});

			_.forEach(emptyFilters, function (x) {
				g.RemoveFilter(x);
			});

			if (g.Filters().length == 0 && g.FilterGroups().length == 0 && !g.isRoot) {
				emptyGroups.push(g);
			}
		});

		_.forEach(emptyGroups, function (g) {
			parent.RemoveFilterGroup(g);
		})
	}

	self.buildInValueList = function (e) {
		var vals = e.ValueIn();
		var ft = e.Field() ? e.Field().fieldType : '';
		if (['Int', 'Date', 'DateTime', 'Boolean'].indexOf(ft) === -1) {
			return vals.map(function (v) { return "'" + ('' + v).replace(/'/g, "''") + "'"; }).join(",");
		}
		return vals.join(",");
	};

	self.BuildFilterData = function (filtergroup) {

		var groups = [];
		_.forEach(filtergroup, function (g) {

			var filters = [];
			_.forEach(g.Filters(), function (e, i) {
				if (!e.Field()) return;
				var fieldData = _.find(self.SelectedFields(), function (x) { return x.fieldId == e.Field().fieldId });
				var hasTimeInDate = fieldData && (fieldData.fieldFormat() == 'Time' || fieldData.fieldFormat() == 'Date and Time');
				var f = (e.Apply() && e.IsFilterOnFly) || !e.IsFilterOnFly ? {
					SavedReportId: self.ReportID(),
					FieldId: e.Field().fieldId,
					AndOr: i == 0 ? g.AndOr() : e.AndOr(),
					Operator: e.Operator(),
					Value1: hasTimeInDate ? (e.Operator() == "in" || e.Operator() == "not in" ? (e.ValueIn().length > 0 ? self.buildInValueList(e) : e.Value()) : (e.Operator().indexOf("blank") >= 0 || e.Operator() == 'all' || e.Operator() == 'none' || e.Operator() == 'no filter' ? "blank" : (e.Operator() == 'range' ? e.Value() : e.Value() + " " + e.Valuetime())))
										  : (e.Operator() == "in" || e.Operator() == "not in" ? (e.ValueIn().length > 0 ? self.buildInValueList(e) : e.Value()) : (e.Operator().indexOf("blank") >= 0 || e.Operator() == 'all' || e.Operator() == 'none' || e.Operator() == 'no filter' ? "blank" : e.Value())),
					Value2: hasTimeInDate && e.Operator() != 'range' ? (e.Value2() ? e.Value2() + " " + e.Valuetime2() : e.Value2()) : e.Value2(),
					ParentIn: (e.ParentIn() || []).join(","),
					EmailListColumn: e.EmailListColumn ? e.EmailListColumn() : '',
					Filters: i == 0 ? self.BuildFilterData(g.FilterGroups()) : [],
					FilterSettings: ''
				} : null;

				if (f && !f.FieldId) {
					f.FieldId = null;
					if (e.Field().dynamicTableId) {
						f.FilterSettings = JSON.stringify({
							DynamicFieldName: e.Field().fieldName,
							DynamicTableId: e.Field().dynamicTableId
						});
					} else if (e.Field().tableName == 'Custom') {
						f.FilterSettings = JSON.stringify({
							CustomFieldName: e.Field().fieldName,
							CustomFieldFormat: e.Field().fieldFormat(),
							IsCustomField: true
						});
					}
				}

				if (f != null && !f.Value1 && !f.Value2 && !f.EmailListColumn) {
					f = null;
				}
				if (f) filters.push(f);
			});

			if (g.Filters().length == 0 && g.FilterGroups().length > 0) {
				// empty group
				filters = self.BuildFilterData(g.FilterGroups());
			}

			groups.push({
				SavedReportId: self.ReportID(),
				isRoot: g.isRoot,
				AndOr: g.AndOr(),
				Filters: filters,
			});

		});

		return groups;
	};
	self.SeriesDataIntoFilter = function (filtergroup, index) {

		var groups = [];
		_.forEach(filtergroup, function (g) {
			var seriesFilter = [];
			seriesFilter.push(self.AdditionalSeries()[index]);
			var filters = [];
			var fieldIdToSkip = 0;
			_.forEach(seriesFilter, function (e, i) {
				fieldIdToSkip = e.Field().fieldId;
				var f = {
					SavedReportId: self.ReportID(),
					FieldId: e.Field().fieldId,
					AndOr: "AND",
					Operator: e.Operator().toLowerCase(),
					Value1: e.Operator() == "in" || e.Operator() == "not in" ? self.buildInValueList(e) : (e.Operator().indexOf("blank") >= 0 ? "blank" : e.Value()),
					Filters: i == 0 ? self.BuildFilterData(g.FilterGroups()) : []
				};

				if (f != null && !f.Value1 && !f.Value2 && !f.EmailListColumn) {
					f = null;
				}
				if (f) filters.push(f);
			});

			_.forEach(g.Filters(), function (e, i) {

				var f = e.Field().fieldId != fieldIdToSkip && ((e.Apply() && e.IsFilterOnFly) || !e.IsFilterOnFly) ? {
					SavedReportId: self.ReportID(),
					FieldId: e.Field().fieldId,
					AndOr: i == 0 ? g.AndOr() : e.AndOr(),
					Operator: e.Operator(),
					Value1: e.Operator() == "in" || e.Operator() == "not in" ? self.buildInValueList(e) : (e.Operator().indexOf("blank") >= 0 || e.Operator() == 'all' || e.Operator() == 'none' || e.Operator() == 'no filter' ? "blank" : e.Value()),
					Value2: e.Value2(),
					Valuetime: e.Valuetime(),
					Valuetime2: e.Valuetime2(),
					ParentIn: (e.ParentIn() || []).join(","),
					EmailListColumn: e.EmailListColumn ? e.EmailListColumn() : '',
					Filters: i == 0 ? self.BuildFilterData(g.FilterGroups()) : []
				} : null;

				if (f != null && !f.Value1 && !f.Value2 && !f.EmailListColumn) {
					f = null;
				}
				if (f) filters.push(f);
			});

			groups.push({
				SavedReportId: self.ReportID(),
				isRoot: g.isRoot,
				AndOr: g.AndOr(),
				Filters: filters
			});

		});

		return groups;
	};
	self.BuildReportData = function (drilldown, isComparison, index, matrixLevel) {
		self.syncCustomHeaderFromEditor();
		drilldown = _.compact(_.map(drilldown || [], function (x) {
			if (x.isJsonColumn || x.isRuleSet || x.Column.FormatType == 'Csv' || x.Column.FormatType == 'Json' || x.Value.indexOf('/>') >= 0 || x.Column.SqlField == '__') return;
			return x;
		}));
		var hasGroupInDetail = _.find(self.SelectedFields(), function (x) { return x.selectedAggregate() == 'Group in Detail' }) != null;
		var filters = isComparison ? self.SeriesDataIntoFilter(self.FilterGroups(), index) : self.BuildFilterData(self.FilterGroups());

		return {
			ReportID: self.ReportID(),
			ReportName: self.ReportName(),
			ReportDescription: self.ReportDescription(),
			FolderID: self.FolderID(),
			SelectedFieldIDs: _.map(self.SelectedFields(), function (x) { return x.fieldId; }),
			Filters: filters,
			Series: _.map(self.AdditionalSeries(), function (e) {
				return {
					SavedReportId: self.ReportID(),
					FieldId: e.Field().fieldId,
					Operator: e.Operator(),
					Value: e.Value()
				};
			}),
			IncludeSubTotals: self.IncludeSubTotal(),
			EditFiltersOnReport: self.EditFiltersOnReport(),
			ShowUniqueRecords: self.ShowUniqueRecords(),
			ReportSettings: JSON.stringify({
				ShowExpandOption: self.ShowExpandOption(),
				SelectedStyle: self.selectedStyle(),
				DontExecuteOnRun: self.DontExecuteOnRun(),
				barChartStacked: self.barChartStacked(),
				barChartHorizontal: self.barChartHorizontal(),
				pieChartDonut: self.pieChartDonut(),
				lineChartArea: self.lineChartArea(),
				comboChartType: self.comboChartType(),
				heatMapOptions: ko.toJS(self.heatMapOptions),
				gaugeOptions: ko.toJS(self.gaugeOptions),
				funnelOptions: ko.toJS(self.funnelOptions),
				DefaultPageSize: self.DefaultPageSize() || 30,
				noHeaderRow: self.noHeaderRow(),
				noDashboardBorders: self.noDashboardBorders(),
				widgetBorder: self.widgetBorder() || undefined,
				widgetBorderColor: self.widgetBorderColor() || undefined,
				showPriorInKpi: self.showPriorInKpi(),
				PivotColumns: self.PivotColumns(),
				PivotColumnsWidth: _.map(self.ReportColumns(), function (column) {
					return {
						IsPivotField: column.IsPivotField,
						FieldName: column.fieldName,
						FieldWidth: column.fieldWidth && typeof column.fieldWidth == 'function' ?  column.fieldWidth() : ''
					};
				}),
				chartOptions: self.chartOptions(),
				reportHtml: encodeURIComponent(self.getReportHtml()),
				queryPrompt: self.queryPrompt,
				cardView: self.cardView(),
				dontGroupCustom: self.dontGroupCustom(),
				subReports: self.subReports().map(function (sr) { return { fieldId: sr.fieldId, reportId: sr.reportId, name: sr.name, uiId: sr.uiId, hideTitle: sr.hideTitle ? sr.hideTitle() : false, hidePager: sr.hidePager ? sr.hidePager() : false }; }),
				tableSettings: self.tableSettings(),
				kpiSettings: ko.toJS(self.kpiSettings()),
				includeColumnTotal: self.IncludeColumnTotal(),
				totalRowFormat: self.totalRowFormat(),
				subTotalPerGroup: self.subTotalPerGroup(),
				outerGroupLayout: self.outerGroupLayout(),
				outerGroupPageBreak: self.outerGroupPageBreak(),
				outerGroupBandStyles: ko.toJS(self.outerGroupBandStyles()),
				outerGroupHeadingStyle: ko.toJS(self.groupHeadingStyle),
				customJoins: ko.toJS(self.customJoins()),
				customJoinsBaseTableId: self.baseTableIdOverride(),
				ShowFilterDetails: self.ShowFilterDetails(),
				HideReportName: self.HideReportName(),
				matrixOptions: self.isMatrix() ? ko.toJS(self.matrixOptions) : undefined,
				dateSlicers: _.map(self.dateSlicerFilters(), function (f) { return { fieldId: f.Field().fieldId, options: f.slicerOptions() }; }),
				ReportHeaderId: self.ReportHeaderId() || 0,
				UseCustomReportHeader: self.UseCustomReportHeader(),
				CustomReportHeaderHtml: self.UseCustomReportHeader() ? encodeURIComponent(self.customReportHeaderHtml() || '') : '',
			}),
			OnlyTop: drilldown.length > 0 ? null : (self.maxRecords() ? self.OnlyTop() : null),
			IsAggregateReport: drilldown.length > 0 && !hasGroupInDetail ? false : (self.ReportType() == 'List' || self.ReportType() == 'Treemap' || self.dontGroupCustom() ? false : self.AggregateReport()),
			ShowDataWithGraph: self.ShowDataWithGraph(),
			ShowAdminOnly: self.ShowAdminOnly(),
			IsSubReportOnly: self.isSubReportOnly(),
			ShowOnDashboard: self.ShowOnDashboard(),
			HideReportHeader: self.HideReportHeader(),
			HideReportFooter: self.HideReportFooter(),
			SortBy: self.SortByField(),
			SortDesc: self.SortDesc(),
			SelectedSorts: _.map(self.SortFields(), function (x) {
				return {
					FieldId: x.sortByFieldId(),
					Descending: x.sortDesc()
				};
			}),
			ReportType: self.ReportType() == 'Map' && self.mapRegion() ? self.ReportType() + '|' + (self.mapRegion() == 'Other' && self.otherMapRegion() ? 'Other:' + self.otherMapRegion() : self.mapRegion()) : self.ReportType(),
			UseStoredProc: self.useStoredProc(),
			StoredProcId: self.useStoredProc() ? self.SelectedProc().Id : null,
			GroupFunctionList: _.map(self.SelectedFields(), function (x) {
				var effectiveDrillDataFormat = (x.fieldType == 'Date' || x.fieldType == 'DateTime') ? x.drillDataFormat() : '';
				return {
					FieldID: x.fieldId,
					GroupFunc: self.matrixGroupFunc(x, matrixLevel),
					FilterOnFly: x.filterOnFly(),
					Disabled: x.disabled(),
					GroupInGraph: x.groupInGraph(),
					DontSubTotal: x.dontSubTotal(),
					HideInDetail: x.hideInDetail(),
					IsCustom: x.isFormulaField(),
					CustomLabel: x.fieldName,
					DataFormat: x.fieldFormat() == 'None' ? null : x.fieldFormat(),
					CustomFieldDetails: _.map(x.formulaItems(), function (f) {
						return {
							FieldId: f.fieldId(),
							IsParenthesesStart: f.isParenthesesStart() || false,
							IsParenthesesEnd: f.isParenthesesEnd() || false,
							Operation: f.formulaOperation(),
							ConstantValue: f.constantValue(),
							ParameterId: f.parameterId()
						};
					}),
					LinkField: x.linkField(),
					LinkFieldItem: x.linkField() ? x.linkFieldItem.toJs() : null,
					FieldLabel: x.fieldLabel(),
					DecimalPlaces: x.decimalPlaces(),
					FieldSettings: JSON.stringify({
						dateFormat: x.dateFormat(),
						customDateFormat: x.customDateFormat(),
						currencyFormat: x.currencyFormat(),
						fieldLabel2: x.fieldLabel2(),
						drillDataFormat: effectiveDrillDataFormat,
						seriesType: x.seriesType(),
						formulaType: x.formulaType,
						functionConfig: x.functionConfig,
						customSqlField: x.customSqlField,
						sharedCustomFieldId: ko.unwrap(x.sharedCustomFieldId) || undefined,
						sharedFormat: ko.unwrap(x.sharedCustomFieldId) ? x.sharedFormat : undefined,
						outerGroup: x.outerGroup(),
						outerGroupShowLabel: x.outerGroupShowLabel ? x.outerGroupShowLabel() : true,
						groupSlicer: x.groupSlicer ? x.groupSlicer() : false,
						groupSlicerOptions: x.groupSlicerOptions ? x.groupSlicerOptions() : [],
						totalRowAggregate: x.totalRowAggregate(),
						headerAlign: x.headerAlign ? x.headerAlign() : '',
						matrixRole: self.isMatrix() ? x.matrixRole() : undefined,
						matrixAgg: self.isMatrix() ? x.selectedAggregate() : undefined
					}),
					DrillDataFormat: effectiveDrillDataFormat,
					FieldAlign: x.fieldAlign(),
					FontColor: x.fontColor(),
					BackColor: x.backColor(),
					HeaderFontColor: x.headerFontColor(),
					HeaderBackColor: x.headerBackColor(),
					FontBold: x.fontBold(),
					HeaderFontBold: x.headerFontBold(),
					FieldWidth: x.fieldWidth(),
					FieldConditionOp: x.fieldConditionOp(),
					FieldConditionVal: JSON.stringify(x.fieldConditionVal),
					JsonColumnName: x.isJsonColumn && x.jsonColumnName ? x.jsonColumnName : '',
					DynamicTableId: x.dynamicTableId,
					FieldName: x.fieldDbName ?? x.fieldName,
					TableName: x.tableName,
					TotalRowAggregate: x.totalRowAggregate()
				};
			}),
			Schedule: self.isSubReportOnly() ? null : self.scheduleBuilder.toJs(),
			DrillDownRow: drilldown,
			UserId: self.manageAccess.getAsList(self.manageAccess.users),
			ViewOnlyUserId: self.manageAccess.getAsList(self.manageAccess.viewOnlyUsers),
			DeleteOnlyUserId: self.manageAccess.getAsList(self.manageAccess.deleteOnlyUsers),
			UserRoles: self.manageAccess.getAsList(self.manageAccess.userRoles),
			ViewOnlyUserRoles: self.manageAccess.getAsList(self.manageAccess.viewOnlyUserRoles),
			DeleteOnlyUserRoles: self.manageAccess.getAsList(self.manageAccess.deleteOnlyUserRoles),
			ClientId: self.manageAccess.clientId(),
			DataFilters: options.dataFilters,
			DrillDownRowUsePlaceholders: false,
			SelectedParameters: self.useStoredProc() ? _.map(self.Parameters(), function (x) {
				var flyNotApplied = x.filterOnFly && x.filterOnFly() && x.Apply && !x.Apply();
				return {
					UseDefault: flyNotApplied ? true : x.Operator() == 'is default',
					ParameterId: x.Id,
					ParameterName: x.ParameterName,
					Value: flyNotApplied ? x.ParameterValue : (x.Operator() == 'in' ? (ko.unwrap(x.ValueIn) && ko.unwrap(x.ValueIn).length ? ko.unwrap(x.ValueIn) : [x.Value()]).join(",") : x.Value()),
					Operator: flyNotApplied ? 'is default' : x.Operator(),
					FilterOnFly: x.filterOnFly ? x.filterOnFly() === true : false
				}
			}) : []
		};
	};

	self.ValidateTableJoins = function () {
		var tableIds = _.uniq(_.chain(self.SelectedFields())
			.filter(function (x) {
				return (x.tableId || x.tableId > 0) && (!x.dynamicTableId);
			})
			.map(function (x) {
				return x.tableId;
			})
			.value());

		if (tableIds.length <= 1) return $.Deferred().resolve(true).promise();

		var deferred = $.Deferred();
		ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/ValidateTableJoins",
				model: JSON.stringify({
					tableIds: tableIds.join(",")
				})
			}
		}).done(function (result) {
			if (result.d) result = result.d;
			if (result.valid) {
				deferred.resolve(true);
			} else {
				toastr.error(result.message);
				deferred.resolve(false);
			}
		});

		return deferred.promise();
	}

	self.SaveFilterAndRunReport = function () {
		if (!self.validateReport()) {
			toastr.error("Please correct validation issues");
			return;
		}

		var reportData = self.BuildReportData();
		// no filters left means back to the report's filters
		if (self.userIdForFilter && !self.useStoredProc() && !_.some(reportData.Filters, function (g) { return g.Filters && g.Filters.length; })) {
			self.resetToReportFilters();
			return;
		}

		self.pager.currentPage(1);
		saveUserFilters(reportData).done(function () {
			if (self.userIdForFilter) self.usingUserFilters(true);
			self.ExecuteReport();
		});
	}

	// Edit from the run view: the designer saves the report's filters, so show those, not the user's
	self.editLoadedReport = function () {
		self.panels.openPanel('');
		if (!self.userIdForFilter || (self.usingUserFilters() === false && !self.usingUserLayout()) || !self.ReportID()) {
			self.SaveReport(true);
			return true;
		}
		self._skipPopulateReportRun = true;
		self.LoadReport(self.ReportID(), false, '', false, undefined, true).always(function () {
			self._skipPopulateReportRun = false;
		}).done(function () {
			self.SaveReport(true);
		});
		return true;
	};

	var saveUserFilters = function (reportData) {
		return ajaxcall({
			url: options.runReportApiUrl,
			type: "POST",
			data: JSON.stringify({
				method: "/ReportApi/SaveReportFilter",
				SaveReport: false,
				ReportJson: JSON.stringify(reportData),
				adminMode: self.adminMode(),
				userIdForFilter: self.userIdForFilter,
				SubTotalMode: false,
				reportData: '',
				pivotColumn: '',
				pivotFunction: ''
			})
		});
	};

	self.resetToReportFilters = function () {
		var reportData = self.BuildReportData();
		reportData.Filters = [];
		self.pager.currentPage(1);
		saveUserFilters(reportData).done(function () {
			self._skipPopulateReportRun = true;
			self.LoadReport(self.ReportID(), true, '').always(function () {
				self._skipPopulateReportRun = false;
			}).done(function () {
				self.ExecuteReport();
			});
		});
	};

	self.copySqlToClipboard = function (button) {
		copyReportCode(button);
	};

	self.RunReportSqlPreview = function () {
		self.RunReport(false, true, null, null, true);
	}

	self.RunReport = function (saveOnly, skipValidation, dashboardRun, importJson, previewOnly) {
		self.ReportResult().HasError(false);
		saveOnly = saveOnly === true ? true : false;
		skipValidation = skipValidation === true ? true : false;
		if (!saveOnly && self.pager && self.pager.currentPage && self.pager.currentPage() !== 1) {
			self.pager.currentPage(1);
		}
		var _resetSaving = function () { self.savingReport(false); self.savingAndRunning(false); };
		self.setFlyFilters();

		var linkedOverride = self._linkedRunOverride && self._linkedRunOverride.reportId == self.ReportID()
			? self._linkedRunOverride : null;
		if (linkedOverride && !saveOnly && !previewOnly && !importJson) {
			return ajaxcall({
				url: options.runLinkReportUrl,
				data: {
					reportId: self.ReportID(),
					adminMode: self.adminMode(),
					filterId: linkedOverride.filterId,
					filterValue: linkedOverride.filterValue
				}
			}).done(function (linkedReport) {
				if (linkedReport.d) { linkedReport = linkedReport.d; }
				if (linkedReport.result) { linkedReport = linkedReport.result; }
				self.ExecuteReportQuery(linkedReport.ReportSql, linkedReport.ConnectKey, '');
			}).always(function () { _resetSaving(); });
		}
		var saveAlertFlag = false;
		if (!importJson) {
			self.TotalSeries(self.AdditionalSeries().length);
			if (self.TotalSeries() > 0 && !saveOnly && self.ReportMode() != 'dashboard' && self.ReportMode() != 'execute' && !self.activeDesign()) self.ReportMode('start');


			if (self.ReportType() == 'Single') {
				if (self.enabledFields().length != 1) {
					toastr.error("All data fields except one must be hidden for Widget type report");
					_resetSaving(); return;
				}
			}
			if (self.SelectedFields().length === 0) {
				if (!skipValidation) {
					toastr.error("Please select at least one data field");
				}
				self.activeDesignRunning = false;
				_resetSaving(); return;
			}
			var s = self.SelectedFields();
			var idx = _.map(_.filter(s, f => f.selectedAggregate() == 'Pivot'), f => _.indexOf(s, f));
			if (idx.length > 1 && _.max(idx) - _.min(idx) + 1 != idx.length) {
				toastr.error("All Pivot fields must be next to each other.");
				_resetSaving(); return;
			}
			if (_.filter(self.SelectedFields(), function (x) { return x.selectedAggregate() == 'Pivot' }).length > 1) {
				toastr.error("Select only one data field for Pivot.");
				_resetSaving(); return;
			}
			if (self.SelectedFields().slice(-1)[0]?.selectedAggregate() === 'Pivot') {
				toastr.error("Pivot field cannot be the last column.");
				_resetSaving(); return;
			}
			if (self.IsDynamicFieldFirstColumn(0) || self.IsAllDynamicFieldSelected()) {
				toastr.error("Dynamic cannot be first column.\n Cannot be only dynamic without a parent field.");
				_resetSaving(); return;
			}
			if (!skipValidation && !self.validateReport()) {
				toastr.error("Please correct validation issues");
				_resetSaving(); return;
			}
			let field = self.FilterGroups()[0]?.FilterGroups()[0]?.Filters()[0]?.Field();
			if (field && field.fieldId === 0 && field.dynamicTableId != null) {
				toastr.error("You can not use dynamic field is first in filter group");
				_resetSaving(); return;
			}
		}
		return self.ValidateTableJoins().done(function (isValid) {
			if (isValid) {
				var i = 0;
				var isComparison = false;
				var isExecuteReportQuery = false;
				var listReloaded = false;
				var _result = null;
				var isAutoRun = (self.activeDesign() && skipValidation) || dashboardRun;
				var discards = self._discards;
				var _saveReport = self.canSaveCurrentReport() && !isComparison && previewOnly !== true && (saveOnly || (!isAutoRun && !skipValidation)) ? (saveOnly || self.SaveReport()) : false;
				var seriesCount = self.AdditionalSeries().length;
				self.allSqlQueries('');
				var promises = [];
				var orderedSqls = [];
				do {
					if (i > 0) {
						isComparison = true;
					}

					(function (idx) {
						promises.push(ajaxcall({
							url: options.runReportApiUrl,
							type: "POST",
							data: JSON.stringify({
								method: "/ReportApi/RunReport",
								SaveReport: _saveReport && idx === 0,
								ReportJson: importJson ? JSON.stringify(importJson) : JSON.stringify(self.BuildReportData([], isComparison, idx - 1)),
								adminMode: self.adminMode(),
								applyClientInAdmin: importJson ? false : self.appSettings.useClientIdInAdmin,
								BypassDataFiltersToUpdate: self.bypassEnabled() ? (self.bypassMode() === "all" ? "/all/" : self.bypassSpecificIds().join(",")) : "",
								userIdForFilter: self.userIdForFilter,
								SubTotalMode: false,
								useAltPivot: self.appSettings.useAltPivot
							}),
							noBlocking: dashboardRun === true || self.activeDesign()
						}).done(function (result) {
							if (result.d) { result = result.d; }
							if (result.result) { result = result.result; }
							_result = result;
							if (_saveReport) self.isDirty(false);
							orderedSqls[idx] = result.sql;
							if (options.dashboardId && !self.ReportID() && result.reportId) {
								ajaxcall({
									url: options.apiUrl,
									data: {
										method: "/ReportApi/AddReportToDashboard",
										model: JSON.stringify({
											dashboardId: options.dashboardId,
											reportId: result.reportId
										})
									},
									noBlocking: true
								});
							}
							self.ReportID(result.reportId);

							if (previewOnly !== true && (self.SaveReport() || saveOnly)) {
								if (saveOnly && !saveAlertFlag) {
									saveAlertFlag = true;
									_resetSaving();
									if (!self._navigatingToSubReport) {
										toastr.success(importJson ? ((importJson.ReportName ?? 'Report') + ' Imported') : ((self.ReportName() ?? 'Report') + ' Saved'));
									}
									self.allSqlQueries("");
									self.LoadAllSavedReports(true);
									if (self.editingSubReportParentId() && self._userInitiatedSave) {
										self._userInitiatedSave = false;
										self._subReportReturnTimer = setTimeout(function () {
											self.returnToParentReport();
										}, 3000);
										toastr.info(
											'<span>Returning to parent report... <a href="#" onclick="event.preventDefault();" class="stay-on-subreport"><strong>Stay on this report</strong></a></span>',
											'Sub report saved',
											{
												timeOut: 3000,
												extendedTimeOut: 0,
												closeButton: true,
												allowHtml: true,
												onShown: function () {
													$('.stay-on-subreport').on('click', function () {
														clearTimeout(self._subReportReturnTimer);
														self.editingSubReportParentId(null);
														self.editingSubReportParentName('');
														toastr.clear();
														toastr.success('Staying on current report');
													});
												}
											}
										);
									} else {
										self._userInitiatedSave = false;
									}
								}
							}
						}));
					})(i);
					if (importJson) self.importRequest = promises[0];
					i++;
				}
				while (i < seriesCount + 1);
				return $.when.apply($, promises).done(function () {
					self.allSqlQueries(orderedSqls.join(','));
					if (previewOnly === true) {
						self.ExecuteReportQuery(self.allSqlQueries(), _result.connectKey, _reportSeries, false, true);
						$("#sqlModal").modal('show');
						return;
					}

					if (saveOnly) {
						return;
					}

					if (self.ReportMode() == "execute" || self.ReportMode() == "dashboard" || previewOnly === true) {
						self.setupSettingsDirtyCheck();
						isExecuteReportQuery = true;
						var _reportSeries = self.AdditionalSeries().length > 0
							? _.map(self.AdditionalSeries(), function (e) { return e.Value(); }).join(',')
							: self.ReportSeries;
						self.ExecuteReportQuery(self.allSqlQueries(), _result.connectKey, _reportSeries);
					}

					if (!isAutoRun) {
						_resetSaving();
						if (_saveReport) {
							toastr.success((self.ReportName() || 'Report') + ' Saved');
							// the list shows folder, name and access, so pick up what was just saved
							self.LoadAllSavedReports(true);
							listReloaded = true;
							if (self.editingSubReportParentId() && self._userInitiatedSave) {
								self._userInitiatedSave = false;
								self._subReportReturnTimer = setTimeout(function () {
									self.returnToParentReport();
								}, 3000);
								toastr.info(
									'<span>Returning to parent report... <a href="#" onclick="event.preventDefault();" class="stay-on-subreport"><strong>Stay on this report</strong></a></span>',
									'Sub report saved',
									{
										timeOut: 3000,
										extendedTimeOut: 0,
										closeButton: true,
										allowHtml: true,
										onShown: function () {
											$('.stay-on-subreport').on('click', function () {
												clearTimeout(self._subReportReturnTimer);
												self.editingSubReportParentId(null);
												self.editingSubReportParentName('');
												toastr.clear();
												toastr.success('Staying on current report');
											});
										}
									}
								);
							}
						}
						options.reportWizard.modal('hide');						
					}

					if (discards !== self._discards) return;
					if (isExecuteReportQuery === false) {
						if (self.ReportMode().indexOf('export-' ) == 0) {
							if (self._reportChangedTimer) {
								clearTimeout(self._reportChangedTimer);
								self._reportChangedTimer = null;
							}
							self.ReportID(_result.reportId);
							self.currentSql(_result.sql);
							self.currentConnectKey(_result.connectKey);
							var useAltPdf = ko.unwrap(self.appSettings && self.appSettings.useAltPdf);
							var exportMode = self.ReportMode();
							self.ReportMode('start');
							self.countForExport(_result.sql, _result.connectKey).always(function () {
							switch (exportMode) {
								case 'export-pdf':
								case 'export-pdfalt':
									if (useAltPdf) self.downloadPdfAlt(); else self.downloadPdf(); break;
								case 'export-pdf-debug':
									self.downloadPdf(true); break;									
								case 'export-excel':
									self.downloadExcel(); break;
								case 'export-excel-sub':
									self.downloadExcelWithDrilldown(); break;
								case 'export-csv':
									self.downloadCsv(); break;
								case 'export-json':
									self.downloadReportJson(); break;
							}
							});
							return;
						}
						if (!self.activeDesign() && !listReloaded) {
							self.LoadAllSavedReports(true);
						}
						if (options.samePageOnRun || dashboardRun || self.activeDesign()) {
							self.ReportID(_result.reportId);
							self.setupSettingsDirtyCheck();
							self.ExecuteReportQuery(self.allSqlQueries(), _result.connectKey, _.map(self.AdditionalSeries(), function (e, i) {
								self.activeDesignRunning = false;
								return e.Value();
							}).join(','));

							if (self.ReportMode() != 'design') self.ReportMode("execute");

							self.initReportHeaderForRun();
							if (self.useReportFooter()) {
								self.footerDesigner.init(true);
							}
						}
						else {
							redirectToReport(options.runReportUrl, {
								reportId: _result.reportId,
								reportName: self.ReportName(),
								reportDescription: self.ReportDescription(),
								includeSubTotal: self.IncludeSubTotal(),
								includeColumnTotal: self.IncludeColumnTotal(),
								showUniqueRecords: self.ShowUniqueRecords(),
								aggregateReport: (self.ReportType() == 'List' || self.ReportType() == 'Treemap' || self.dontGroupCustom()) ? false : self.AggregateReport(),
								showDataWithGraph: self.ShowDataWithGraph(),
								showAdminOnly: self.ShowAdminOnly(),
								reportSql: self.allSqlQueries(),
								connectKey: _result.connectKey,
								reportFilter: JSON.stringify(_.map(self.FlyFilters(), function (x) { return ko.toJS(x); })),
								reportType: self.ReportType(),
								selectedFolder: self.SelectedFolder() != null ? self.SelectedFolder().Id : 0,
								reportSeries: _.map(self.AdditionalSeries(), function (e, i) {
									return e.Value();
								})
							});
						}
					}
				});
			}
		});
	};

	self.printReport = function () {
		self.processReportResult(options.reportData, options.reportSql, options.reportConnect, options.ReportSeries);
	}
	
	self.processReportResult = function (result, reportSql, connectKey, reportSeries, previewOnly) {

		var reportResult = self.ReportResult();
		reportResult.HasError(result.HasError);
		reportResult.Exception(result.Exception);
		reportResult.Warnings(result.Warnings);
		reportResult.ReportDebug(result.ReportDebug);
		reportResult.ReportSql(formatReportCode(result.ReportSql));
		self.ReportSeries = reportSeries;
		if (result.HasError || previewOnly === true) return;
		function isContained(src, dst) {
			return typeof src === 'string' && typeof dst === 'string' && dst.includes(src);
		}
		const comparisonSuffix = /\((This (Month|Week) Last Year|Last (Year|Month|Week)( Last Year)?( To Date)?|\d+ (Year|Month|Week)s? ago( To Date)?)\)$/i;
		function matchColumnName(src, dst, dbSrc, dbDst, agg) {
			if (dst && dst.includes("|")) {
				dst = dst.split("|").pop().trim();
			}
			if (src == dst) return true;
			if (dbSrc && dbDst && dbSrc == dbDst) return true;

			if (agg && dbSrc && dbDst && agg + '(' + dbSrc + ')' == dbDst) return true;
			if (agg == 'Count Distinct' && dbSrc && dbDst && 'Count(Distinct ' + dbSrc + ')' == dbDst) return true;
			if ((agg == '% over Count' || agg == '% over Sum') && src && dst && isContained(src, dst)) return true;
			if (comparisonSuffix.test(dst)) {
				dst = dst.replace(comparisonSuffix, '').trim();
				if (src == dst) return true;
			}

			if (dst.indexOf('(Count)') < 0 && dst.indexOf("(Avg)") < 0 && dst.indexOf("(Sum)") < 0 && dst.indexOf("(Average)") < 0)
				return false;

			dst = (dst || "")
				.replace("(Count)", "")
				.replace("(Avg)", "")
				.replace("(Average)", "")
				.replace("(Sum)", "")
				.trim();

			src = (src || "").trim()
			src = (src.endsWith("Id") || src.endsWith("ID") ? src.slice(0, -2) : src).trim();

			return src == dst;
		}

		function processCols(cols, skipColDetails = false) {
			if (skipColDetails !== true) self.columnDetails([]);
			_.forEach(cols, function (e, i) {
				var col;
				if (self.useStoredProc()) {
					col = _.find(self.SelectedFields(), function (x) { return matchColumnName(x.procColumnName, e.ColumnName); });
					e.hideStoredProcColumn = (col ? col.disabled() : false);
					if (col) col.hideStoredProcColumn = e.hideStoredProcColumn;
				}
				else if (e.FormatType == 'Json') {
					col = _.find(self.SelectedFields(), function (x) { return matchColumnName(x.jsonColumnName, e.ColumnName); });
				}
				else {

					if (self.SelectedFields()[i]) {
						var _col = self.SelectedFields()[i];
						if (_col.dbField == e.SqlField || (_col.hasForeignKey && `[${_col.foreignTable}].[${_col.foreignValueField}]` == e.SqlField)) col = self.SelectedFields()[i];
					}

					if (!col) col = _.find(self.SelectedFields(), function (x) { return x.dbField == e.SqlField; });
					if (!col) col = _.find(self.SelectedFields(), function (x) { return matchColumnName(x.fieldName, e.ColumnName, x.dbField, e.SqlField, x.selectedAggregate()); });
				}
				const comparison = col && col.fieldLabel && col.fieldLabel() ? e.ColumnName.match(comparisonSuffix) : null;
				if (comparison) e.ColumnName = col.fieldLabel() + ' ' + comparison[0];
				if (col && col.linkField()) {
					e.linkItem = col.linkFieldItem.toJs();
					e.linkField = true;
				} else {
					e.linkItem = {};
					e.linkField = false;
				}
				col = col || { fieldName: e.ColumnName };
				col.currencySymbol = col.currencyFormat ? col.currencyFormat() : null;
				col.decimalPlacesDigit = col.decimalPlaces ? col.decimalPlaces() : null;
				col.fieldFormating = col.fieldFormat ? col.fieldFormat() : null;
				col.IsPivotField = e.IsPivotField ;
				if (skipColDetails !== true) self.columnDetails.push(col);

				e.decimalPlaces = col.decimalPlaces || ko.observable();
				e.currencyFormat = col.currencyFormat || ko.observable();
				e.dateFormat = col.dateFormat || ko.observable();
				e.customDateFormat = col.customDateFormat || ko.observable();
				e.fieldLabel2 = col.fieldLabel2 || ko.observable();
				e.fieldAlign = col.fieldAlign || ko.observable();
				e.groupAggregate = col.selectedAggregate || null;
				e.fieldConditionOp = col.fieldConditionOp || ko.observable();
				e.fieldConditionVal = col.fieldConditionVal || [];
				e.fieldFormat = col.fieldFormat || ko.observable();
				e.fieldLabel = comparison ? ko.observable(e.ColumnName) : (col.fieldLabel || ko.observable());
				e.fieldName = e.ColumnName || col.fieldName;
				e.fieldWidth = ko.computed(function () {
					var foundColumn = self.PivotColumnsWidth()?.find(function (col) {
						return col.FieldName === e.fieldName && col.IsPivotField === true;
					});
					if (foundColumn && foundColumn.FieldWidth) {
						return ko.observable(foundColumn.FieldWidth);
					} else {
						return col.fieldWidth || ko.observable(); 
					}
				})();
				e.fontBold = col.fontBold || ko.observable();
				e.drillDataFormat = col.drillDataFormat || ko.observable();
				e.seriesType = col.seriesType || ko.observable();
				e.headerFontBold = col.headerFontBold || ko.observable();
				e.headerAlign = col.headerAlign || ko.observable('');
				e.outerGroupShowLabel = col.outerGroupShowLabel || ko.observable(true);
				e.headerFontColor = col.headerFontColor || ko.observable();
				e.headerBackColor = col.headerBackColor || ko.observable();
				e.fieldId = col.fieldId;
				e.fontColor = col.fontColor || ko.observable();
				e.backColor = col.backColor || ko.observable();
				e.groupInGraph = col.groupInGraph || ko.observable();
				e.dontSubTotal = col.dontSubTotal || ko.observable();
				e.fieldType = col.fieldType;
				e.jsonColumnName = col.jsonColumnName;
				e.isJsonColumn = col.fieldType == 'Json';
				e.functionConfig = col.functionConfig;
				e.customSqlField = col.customSqlField;
				e.outerGroup = col.outerGroup || ko.observable(false);
				e.colIndex = i;
				e.pagerIndex = function ($parents) {
					return $parents[1].pager ? 1
						: $parents[3].pager ? 3 : 5;
				}

				e.toggleOuterGroup = function () {
					e.outerGroup(!e.outerGroup());			
				}

				var registerOuterGroup = function () {
					if (self.OuterGroupColumns().find(x => x.fieldId == col.fieldId)) return;
					self.OuterGroupColumns.push({
						fieldId: col.fieldId,
						fieldName: col.fieldName,
						fieldLabel: col.fieldLabel,
						showLabel: e.outerGroupShowLabel,
						fieldIndex: e.colIndex,
						rowData: _.uniq(_.map(result.ReportData.Rows, function (r) {
							return r.Items[e.colIndex].FormattedValue;
						})).sort(),
						remove: function () {
							col._outerGroup = false;
							if (col.selectedAggregate && col.selectedAggregate() === 'Outer Group') col.selectedAggregate('Group');
							self.OuterGroupColumns.remove(this);
							if (e.outerGroup()) e.outerGroup(false);
						}
					});
				};
				if (!skipColDetails) {
					if (col._outerGroupSubscription) col._outerGroupSubscription.dispose();
					col._outerGroupSubscription = e.outerGroup.subscribe(function (newValue) {
						if (newValue) {
							registerOuterGroup();
						} else {
							const entry = self.OuterGroupColumns().find(x => x.fieldId === col.fieldId);
							if (entry && typeof entry.remove === "function") entry.remove();
						}
					});
				}

				e.setupFieldOptions = function () {
					col.setupFieldOptions();
				}

				var existingOuterGroup = !skipColDetails ? _.find(self.OuterGroupColumns(), { fieldId: e.fieldId }) : null;
				if (existingOuterGroup) {
					existingOuterGroup.fieldIndex = e.colIndex;
					existingOuterGroup.rowData = _.uniq(_.map(result.ReportData.Rows, function (r) { return r.Items[e.colIndex].FormattedValue; })).sort();
				}
				var wantsOuterGroup = (ko.isObservable(col.outerGroup) ? col.outerGroup() : !!col._outerGroup)
					|| (col.selectedAggregate && col.selectedAggregate() == 'Outer Group');
				if (!skipColDetails && wantsOuterGroup) {
					if (!e.outerGroup()) e.outerGroup(true);
					else registerOuterGroup();
				}
			});
		}

		function getDateRange(compareTo, n) {
			var start, end;
			n = parseInt(n, 10) || 0; // saved as text
			var today = new Date();
			today.setHours(0, 0, 0, 0);
			var dayOfWeek = today.getDay(); // Day of week (0-6, Sunday is 0)
			var dayOfMonth = today.getDate(); // Day of month (1-31)
			var month = today.getMonth();
			var year = today.getFullYear();

			switch (compareTo) {
				case 'Today':
					start = end = today;
					break;
				case 'Today +':
					start = today;
					end = new Date(today);
					end.setDate(today.getDate() + n); // End is next day
					break;
				case 'Today -':
					start = new Date(today);
					start.setDate(today.getDate() - n); // Start is previous day
					end = today;
					break;
				case 'Yesterday':
					start = end = new Date(today);
					start.setDate(today.getDate() - 1);
					break;
				case 'This Week':
					start = new Date(today);
					start.setDate(today.getDate() - dayOfWeek); // Adjust to the start of the week (Sunday)
					end = new Date(start);
					end.setDate(start.getDate() + 6); // End of the week (Saturday)
					break;
				case 'Last Week':
					start = new Date(today);
					start.setDate(today.getDate() - dayOfWeek - 7); // Adjust to the start of last week
					end = new Date(start);
					end.setDate(start.getDate() + 6); // End of last week
					break;
				case 'This Month':
					start = new Date(year, month, 1); // First day of this month
					end = new Date(year, month + 1, 0); // Last day of this month
					break;
				case 'Last Month':
					start = new Date(year, month - 1, 1); // First day of last month
					end = new Date(year, month, 0); // Last day of last month
					break;
				case 'This Year':
					start = new Date(year, 0, 1); // First day of this year
					end = new Date(year, 11, 31); // Last day of this year
					break;
				case 'Last Year':
					start = new Date(year - 1, 0, 1); // First day of last year
					end = new Date(year - 1, 11, 31); // Last day of last year
					break;
				case 'This Week To Date':
					start = new Date(today);
					start.setDate(today.getDate() - dayOfWeek);
					end = today;
					break;
				case 'This Month To Date':
					start = new Date(year, month, 1);
					end = today;
					break;
				case 'This Year To Date':
					start = new Date(year, 0, 1);
					end = today;
					break;
				case 'Last 30 Days':
					start = new Date(today);
					start.setDate(today.getDate() - 30);
					end = today;
					break;
				case '>= Today':
					start = today;
					end = null;
					break;
				case '<= Today':
					start = new Date(-8640000000000000);
					end = today;
					break;
				case '>= Today +':
					start = new Date(today);
					start.setDate(today.getDate() + (n || 0));
					end = null;
					break;
				case '<= Today +':
					start = new Date(-8640000000000000);
					end = new Date(today);
					end.setDate(today.getDate() + (n || 0));
					break;
				case '>= Today -':
					start = new Date(today);
					start.setDate(today.getDate() - (n || 0));
					end = null;
					break;
				case '<= Today -':
					start = new Date(-8640000000000000);
					end = new Date(today);
					end.setDate(today.getDate() - (n || 0));
					break;
				default:
					start = end = today;
					break;
			}
			return { start, end };
		}

		function decodeHtmlEntities(html) {
			const txt = document.createElement("textarea");
			txt.innerHTML = html;
			return txt.value;
		}

		function splitOuterGroupTemplate(body, keys) {
			var cacheKey = keys.join('\u0001') + '\u0002' + body;
			if (self._outerGroupTemplateCache && self._outerGroupTemplateCache.key === cacheKey) return self._outerGroupTemplateCache.value;
			var serialize = function (node) {
				var d = document.createElement('div');
				d.appendChild(node.cloneNode(true));
				return decodeHtmlEntities(d.innerHTML);
			};
			var wrap = function (node, inner, edge) {
				var d = document.createElement('div');
				var shell = node.cloneNode(false);
				if (edge === 'before') { shell.style.marginBottom = '0'; inner = inner.replace(/(\s| |<br\s*\/?>)+$/i, ''); }
				if (edge === 'after') { shell.style.marginTop = '0'; inner = inner.replace(/^(\s| |<br\s*\/?>)+/i, ''); }
				d.appendChild(shell);
				var outer = decodeHtmlEntities(d.innerHTML);
				var close = outer.lastIndexOf('</');
				return close >= 0 ? outer.substring(0, close) + inner + outer.substring(close) : outer + inner;
			};
			var split = function (nodes, key) {
				var parts = nodes.map(serialize);
				var k = -1;
				parts.forEach(function (x, i) { if (x.indexOf(key) >= 0) k = i; });
				if (k < 0) return null;
				var node = nodes[k];
				var tail = parts[k].substring(parts[k].lastIndexOf(key) + key.length);
				if (node.nodeType === 1 && node.childNodes.length && tail.indexOf('{{') >= 0) {
					var inner = split(Array.prototype.slice.call(node.childNodes), key);
					if (inner) return [parts.slice(0, k).join('') + wrap(node, inner[0], 'before'), wrap(node, inner[1], 'after') + parts.slice(k + 1).join('')];
				}
				return [parts.slice(0, k + 1).join(''), parts.slice(k + 1).join('')];
			};
			var holder = document.createElement('div');
			var rest = body.replace(/(\s*<p[^>]*>(\s| |&nbsp;|<br\s*\/?>)*<\/p>)+\s*$/i, ''), sections = [];
			_.forEach(keys, function (k) {
				holder.innerHTML = rest;
				var r = split(Array.prototype.slice.call(holder.childNodes), '{{' + k + '}}');
				if (r) { sections.push(r[0]); rest = r[1]; } else sections.push('');
			});
			var value = { sections: sections, detail: rest, groupOpen: '', rowTemplate: null, groupClose: '' };
			if (rest.indexOf('html-report-table-standard') >= 0) {
				var m = rest.match(/(<table[\s\S]*?<thead[\s\S]*?<\/thead>\s*<tbody>)([\s\S]*?)(<\/tbody>\s*<\/table>)/i);
				if (m) {
					value.groupOpen = rest.substring(0, m.index) + m[1];
					value.rowTemplate = m[2];
					value.groupClose = m[3] + rest.substring(m.index + m[0].length);
				}
			}
			self._outerGroupTemplateCache = { key: cacheKey, value: value };
			return value;
		}

		function processRow(row, columns, subreportsRan, outerGroupIndicesToSuppress, outerGroupLevel) {
			// Custom (html) tables stitch every row into the first one, so inline sub reports find their spot by row
			var rowIndex = row.__rowIndex || 0;
			let fullHtml = decodeHtmlEntities(self.reportHtml());
			let header = "", body = fullHtml, footer = "";

			if (self.ReportType() == 'Html') {
				let parts = fullHtml.split("{{headerbreak}}");
				header = parts.length > 1 ? parts[0] : "";
				let rest = parts.length > 1 ? parts[1] : parts[0];
				parts = rest.split("{{footerbreak}}");
				body = parts[0];
				footer = parts.length > 1 ? parts[1] : "";

				var outerGroupHandled = false;
				if (outerGroupLevel != null && outerGroupPlaceholderKeys.length > 0 && !outerGroupInTableRow
					&& body.indexOf('html-report-table-grouped') < 0 && body.indexOf('html-report-table-transposed') < 0) {
					var ogTpl = splitOuterGroupTemplate(body, outerGroupPlaceholderKeys);
					var startsGroup = outerGroupLevel < ogTpl.sections.length;
					var ogOut = '';
					if (ogTpl.rowTemplate !== null && startsGroup && !row.__isFirstRow) ogOut += ogTpl.groupClose;
					if (startsGroup && !row.__isFirstRow && outerGroupLevel === 0 && self.outerGroupPageBreak()) ogOut += '<div style="break-before: page; page-break-before: always;"></div>';
					for (var ogI = outerGroupLevel; ogI < ogTpl.sections.length; ogI++) ogOut += ogTpl.sections[ogI];
					if (ogTpl.rowTemplate !== null) {
						if (startsGroup) ogOut += ogTpl.groupOpen;
						ogOut += ogTpl.rowTemplate;
						if (row.__isLastRow) ogOut += ogTpl.groupClose;
					} else {
						ogOut += ogTpl.detail;
					}
					body = ogOut;
					outerGroupHandled = true;
				}
				// detect standard table
				if (outerGroupHandled) {
				}
				else if (body.indexOf("html-report-table-standard") >= 0) {
					let match = body.match(/(<table[\s\S]*?<thead[\s\S]*?<\/thead>\s*<tbody>)([\s\S]*?)(<\/tbody>\s*<\/table>)/i);
					if (match) {
						const tableHeader = match[1];
						const rowTemplate = match[2];
						const tableFooter = match[3];

						if (row.__isFirstRow) body = tableHeader + rowTemplate + tableFooter;
						else body = rowTemplate;
					}
				}
				// detect grouped table
				else if (body.indexOf("html-report-table-grouped") >= 0) {
					// Robust parsing: don't rely on <tbody> tags (Summernote may strip them)
					var _theadM = body.match(/<thead[\s\S]*?<\/thead>/i);
					var _tblEnd = body.lastIndexOf('</table>');
					if (_theadM && _tblEnd > 0) {
						var _thIdx = body.indexOf(_theadM[0]) + _theadM[0].length;
						var gTableTop = body.substring(0, _thIdx) + '<tbody>';
						var gTableBot = '</tbody>' + body.substring(_tblEnd);
						var gTbody = body.substring(_thIdx, _tblEnd).replace(/<\/?tbody[^>]*>/gi, '').trim();

						// Parse every <tr> and classify as group-header or data.
						// Primary: does the row contain an outer-group placeholder?
						// Fallback: does it have the html-report-group-header class?
						// This lets the user freely edit/delete header rows.
						var allTrs = gTbody.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
						var groupHeaderTrs = [];
						var dataTrs = [];

						var changedGroupHeaderTrs = [];
						allTrs.forEach(function (tr) {
							var isHeader = false;
							var trLevel = -1;
							if (outerGroupPlaceholderKeys.length > 0) {
								outerGroupPlaceholderKeys.forEach(function (ph, level) {
									if (tr.indexOf('{{' + ph + '}}') >= 0) trLevel = level;
								});
								isHeader = trLevel >= 0;
							}
							if (!isHeader) {
								isHeader = /class="[^"]*html-report-group-header/.test(tr);
							}
							if (isHeader) {
								groupHeaderTrs.push(tr);
								if (outerGroupLevel == null || trLevel < 0 || trLevel >= outerGroupLevel) changedGroupHeaderTrs.push(tr);
							}
							else dataTrs.push(tr);
						});

						var groupRows = groupHeaderTrs.join('');
						var dataRow = dataTrs.join('');

						if (row.__isFirstRow) {
							body = gTableTop + groupRows + dataRow + gTableBot;
						} else if (!outerGroupIndicesToSuppress) {
							// First row of a new group
							body = '<!-- outer-group-break -->' + changedGroupHeaderTrs.join('') + dataRow;
						} else {
							// Continuation of same group
							body = dataRow;
						}
					}
				}
				// detect transposed table
				else if (body.indexOf("html-report-table-transposed") >= 0) {
					let match = body.match(/(<table[^>]*class="[^"]*html-report-table-transposed[^"]*"[^>]*>)([\s\S]*?)(<\/table>)/i);
					if (match) {
						let tableHeader = match[1];
						let rowsBlock = match[2];
						let tableFooter = match[3];

						if (row.__isFirstRow) {
							body = tableHeader + rowsBlock + tableFooter;
						} else {
							const tbody = rowsBlock.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
							const rowsOnly = tbody ? tbody[1] : rowsBlock;

							const extraValueTds = [];
							rowsOnly.replace(/<tr[^>]*>([\s\S]*?)<\/tr>/gi, (_, trContent) => {
								const tdMatch = trContent.match(/<td[^>]*>[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i);
								if (tdMatch) {
									extraValueTds.push("<td>" + tdMatch[1].trim() + "</td>");
								}
							});
							body = extraValueTds.join("");
						}
					}
				}
				// Outer-group template splitting:
				// For non-first rows of a group, strip everything up to and including
				// the last outer-group placeholder so only the inner-row portion renders.
				if (!outerGroupHandled && outerGroupIndicesToSuppress && outerGroupPlaceholderKeys.length > 0
					&& fullHtml.indexOf('html-report-table-standard') < 0
					&& fullHtml.indexOf('html-report-table-transposed') < 0
					&& fullHtml.indexOf('html-report-table-grouped') < 0) {
					var _splitPos = 0;
					_.forEach(outerGroupPlaceholderKeys, function(ph) {
						var _s = '{{'+ ph + '}}';
						var _p = body.lastIndexOf(_s);
						if (_p >= 0 && _p + _s.length > _splitPos) _splitPos = _p + _s.length;
					});
					if (_splitPos > 0) body = body.substring(_splitPos);
				}
			}

			let renderedHtml = body;

			_.forEach(row, function (r, i) {
				r.LinkTo = '';
				var col = columns[i];
				if (col && col.linkField) {
					var linkItem = col.linkItem;
					var link = '';
					if (linkItem.LinksToReport) {
						link = options.runReportUrl + '?linkedreport=true&reportId=' + linkItem.LinkedToReportId;
						if (linkItem.SendAsFilterParameter && r.Value) {
							link += '&filterId=' + linkItem.SelectedFilterId + '&filterValue=' + r.Value.replace(/['"]+/g, '');
						}
						(function (lnkItem, rowVal) {
							r._runLinkedReportInPlace = function () {
								var fid = lnkItem.SendAsFilterParameter ? (lnkItem.SelectedFilterId || 0) : 0;
								var fval = (lnkItem.SendAsFilterParameter && rowVal) ? rowVal.replace(/['"]+/g, '') : '0';
								self.runLinkedReportInPlace(lnkItem.LinkedToReportId, fid, fval);
								return false;
							};
						})(linkItem, r.Value);
					}
					else {
						var val = r.LabelValue ? r.LabelValue.replace(/['"]+/g, '') : '';
						link = /\{value\}/i.test(linkItem.LinkToUrl || '')
							? linkItem.LinkToUrl.replace(/\{value\}/gi, encodeURIComponent(val))
							: linkItem.LinkToUrl + (linkItem.SendAsQueryParameter ? '?' + linkItem.QueryParameterName + '=' + val : '');
					}
					r.LinkTo = /^(javascript|data|vbscript):/i.test((link || '').replace(/[\u0000-\u0020]+/g, '')) ? '#' : link;

					if (self.subReports().find(sr => (sr.fieldId || 0) == col.fieldId && sr.reportId == linkItem.LinkedToReportId)) {
						// Create a lightweight placeholder immediately so the spinner shows right away
						var srConfig = self.subReports().find(function (sr) { return (sr.fieldId || 0) == col.fieldId && sr.reportId == linkItem.LinkedToReportId; });
						var srOrder = _.findIndex(self.subReports(), function (sr) { return (sr.fieldId || 0) == col.fieldId && sr.reportId == linkItem.LinkedToReportId; });
						var srIsInline = self.ReportType() == 'Html' && self.hasHtmlSubReportPlaceholders();
						var placeholder = {
							_subReportOrder: srOrder,
							_hideTitle: srConfig && srConfig.hideTitle ? srConfig.hideTitle() : false,
							_hidePager: true,
							_isInline: srIsInline,
							_inlineFieldId: col.fieldId || 0,
							_inlineReportId: linkItem.LinkedToReportId,
							_inlineRowIndex: rowIndex,
							_parentReportId: self.ReportID(),
							_parentVM: self,
							_isPlaceholder: true,
							ReportName: ko.observable(''),
							ReportDescription: ko.observable(''),
							CanEdit: function () { return false; },
							ReportID: ko.observable(linkItem.LinkedToReportId),
							ReportType: ko.observable('List'),
							isChart: ko.observable(false),
							ShowDataWithGraph: ko.observable(false),
							IsSubReport: ko.observable(true),
							ReportMode: ko.observable('subreport'),
							ReportResult: ko.observable({
								ReportData: ko.observable(null),
								HasError: ko.observable(false),
								Exception: ko.observable(''),
								Warnings: ko.observable(''),
								ReportDebug: ko.observable(''),
								ReportSql: ko.observable('')
							}),
							pager: {
								totalRecords: ko.observable(0),
								pages: ko.observable(0),
								currentPage: ko.observable(1),
								pageSize: ko.observable(10)
							}
						};
						subreportsRan.push(placeholder);
						var showSubReportError = function (vm) {
							vm.ReportResult().Exception('The report could not be loaded.');
							vm.ReportResult().HasError(true);
						};
						// run sub report
						ajaxcall({
							url: options.runLinkReportUrl,
							data: {
								reportId: linkItem.LinkedToReportId,
								adminMode: self.adminMode(),
								filterId: linkItem.SendAsFilterParameter ? linkItem.SelectedFilterId || 0 : 0,
								filterValue: linkItem.SendAsFilterParameter && r.Value ? r.Value.replace(/['"]+/g, '') || '0' : '0'
							},
							noBlocking: true
						}).done(function (linkedReport) {
							if (linkedReport.d) { linkedReport = linkedReport.d; }
							if (linkedReport.result) { linkedReport = linkedReport.result; }

							var report = new reportViewModel({
								runReportUrl: options.runReportUrl,
								runExportUrl: options.runExportUrl,
								execReportUrl: options.execReportUrl,
								reportWizard: options.reportWizard,
								fieldOptionsModal: options.fieldOptionsModal,
								linkModal: options.linkModal,
								lookupListUrl: options.lookupListUrl,
								runReportApiUrl: options.runReportApiUrl,
								apiUrl: options.apiUrl,
								reportMode: "subreport",
								printPage: self.isPrintPage(),
								reportSql: linkedReport.ReportSql,
								reportId: linkItem.LinkedToReportId,
								reportConnect: linkedReport.ConnectKey,
								users: options.users,
								userRoles: options.userRoles,
								skipDraw: false,
								printReportUrl: options.printReportUrl,
								dataFilters: options.dataFilters,
								getTimeZonesUrl: options.getTimeZonesUrl,
								appSettings: self.appSettings
							});

							report.adminMode(self.adminMode());
							// Set parent linkage BEFORE LoadReport so async renderTable can detect live preview
							report._subReportOrder = srOrder;
							report._hideTitle = srConfig && srConfig.hideTitle ? srConfig.hideTitle() : false;
							report._hidePager = srConfig && srConfig.hidePager ? srConfig.hidePager() : false;
							report._parentReportId = self.ReportID();
							report._parentVM = self;
							report._isInline = srIsInline;
							report._inlineFieldId = col.fieldId || 0;
							report._inlineReportId = linkItem.LinkedToReportId;
							report._inlineRowIndex = rowIndex;

							report.LoadReport(linkItem.LinkedToReportId, true, '', true, false).fail(function () { showSubReportError(report); });

						// Replace placeholder with actual report VM
						var placeholderIdx = subreportsRan.indexOf(placeholder);
						if (placeholderIdx >= 0) {
							subreportsRan.splice(placeholderIdx, 1, report);
						} else {
							subreportsRan.push(report);
						}
						}).fail(function () { showSubReportError(placeholder); });
					}
				}

				col = col || {};
				r.backColor = col.backColor;
				r.fieldAlign = col.fieldAlign;
				r.rowAlign = self.rowAlign;
				r.cellBack = self.cellBack;
				r.cellFont = self.cellFont;
				r.rowBorderCss = self.rowBorderCss;
				r.fieldWidth = col.fieldWidth;
				r.fontBold = col.fontBold;
				r.fontColor = col.fontColor;
				r.fieldId = col.fieldId;
				r.outerGroup = col.outerGroup;
				r.jsonColumnName = col.jsonColumnName;
				r.isJsonColumn = col.isJsonColumn;
				r._backColor = null; r._fontBold = null; r._fontColor = null;
				r.Column.fieldLabel = col.fieldLabel

				r.formattedVal = ko.computed(function () {
					var localeFor = self.dateLocaleFor;
					var ff = col.fieldFormat ? col.fieldFormat() : null;
					var ft = col.fieldType;
					var _parsedDate = self.safeParseDate(r.Value);

					var explicitDateFormat = self.dateFormatTypes.indexOf(ff) >= 0;
					var autoDateField = (!ff || ff === 'Auto') && (ft === 'Date' || ft === 'DateTime' || ft === 'Time');
					var globalDefaultName = (self.appSettings && self.appSettings.defaultDateFormat) || 'United States';
					var resolvedDateFormatName = explicitDateFormat ? (col.dateFormat() || globalDefaultName) : globalDefaultName;
					var dtFormat = localeFor(resolvedDateFormatName);

					var groupAggregate = col.groupAggregate ? ko.unwrap(col.groupAggregate) : '';
					var customMonthYear = groupAggregate === 'Group by Month/Year' && explicitDateFormat && col.dateFormat() === 'Custom' && !!col.customDateFormat();
					var dateGroupedAway = ['Group by Week', 'Group by Month', 'Group by Year', 'Group by Month/Year'].indexOf(groupAggregate) >= 0 && !customMonthYear;
					if ((explicitDateFormat || autoDateField) && !dateGroupedAway) {
						if (_parsedDate) {
							if (explicitDateFormat && col.dateFormat() === 'Custom' && col.customDateFormat()) {
								r.FormattedValue = self.formatDate(r.Value, col.customDateFormat());
							} else {
								var effectiveFormat = explicitDateFormat
									? ff
									: (ft === 'Time' ? 'Time' : 'Date');
								switch (effectiveFormat) {
									case 'Date': r.FormattedValue = _parsedDate.toLocaleDateString(dtFormat, { year: 'numeric', month: 'numeric', day: 'numeric' }); break;
									case 'Date and Time': r.FormattedValue = _parsedDate.toLocaleDateString(dtFormat, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); break;
									case 'Time': r.FormattedValue = _parsedDate.toLocaleTimeString(dtFormat, { hour: 'numeric', minute: 'numeric', second: 'numeric' }); break;
								}
							}
						}
					} else if ((!ff || ff === 'Auto') && ft === 'Percentage') {
						let num = parseFloat(r.FormattedValue);
						if (!isNaN(num)) {
							r.FormattedValue = (num * 100).toFixed(2) + '%';
						} else {
							r.FormattedValue = r.FormattedValue + '%';
						}
					}

					const isBlank = r.Value === null || r.Value === undefined || r.Value === '';
					if (self.decimalFormatTypes.indexOf(ff) >= 0 && !isBlank && !isNaN(r.Value)) {
						r.FormattedValue = self.formatNumber(r.Value, col.decimalPlaces());
						if (ff === 'Percentage') {
							r.FormattedValue = r.FormattedValue + '%';
						}
					}
					if (ff === 'String') {
						r.FormattedValue = r.Value;
					}
					if (ff === 'Currency' && !isBlank) {
						switch (col.currencyFormat()) {
							case '€': r.FormattedValue = '€' + r.FormattedValue; break;
							case '£': r.FormattedValue = '£' + r.FormattedValue; break;
							case '₹': r.FormattedValue = '₹' + r.FormattedValue; break;
							case 'Rs': r.FormattedValue = 'Rs' + r.FormattedValue; break;
							default: r.FormattedValue = '$' + r.FormattedValue; break;
						}
					}

					var fieldDateFmt = explicitDateFormat
						? (col.customDateFormat() || self.dateFormatMappings[col.dateFormat() || globalDefaultName])
						: self.dateFormatMappings[globalDefaultName];
					function asDate(v) {
						if (v == null || v === '') return null;
						if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
						var d = self.safeParseDate(v);
						if (d && !isNaN(d.getTime())) return d;
						try {
							var dp = parseDate(v, fieldDateFmt);
							if (dp && !isNaN(dp.getTime())) return dp;
						} catch (e) {}
						var d2 = new Date(v);
						return isNaN(d2.getTime()) ? null : d2;
					}

					var conditions = col.fieldConditionVal && col.fieldConditionVal.length ? col.fieldConditionVal : [];
					conditions.forEach(function (c) {
						var conditionTrue = false;
						var value = r.Value;
						var operation = c.operator;
						var compareTo = c.value;
						var compareTo2 = c.value2;
						var dataIsNumeric = !isNaN(r.Value);
						var dataIsDate = asDate(r.Value);

						switch (operation) {
							case '=':
								if (dataIsDate) {
									var cmpD = asDate(compareTo);
									conditionTrue = cmpD ? dataIsDate.getTime() == cmpD.getTime() : value == compareTo;
								} else {
									conditionTrue = value == compareTo;
								}
								break;
							case 'in':
								var compareArray = typeof compareTo === "string" ? compareTo.split(",") : [compareTo];
								compareArray = compareArray.map(item => item.trim());
								conditionTrue = compareArray.includes(value);
								break;
							case 'not in':
								var compareArray = typeof compareTo === "string" ? compareTo.split(",") : [compareTo];
								compareArray = compareArray.map(item => item.trim());
								conditionTrue = !compareArray.includes(value);
								break;
							case 'all':
								conditionTrue = true;
								break;
							case 'like':
								conditionTrue = dataIsNumeric ? false : value.includes(compareTo);
								break;
							case 'not like':
								conditionTrue = dataIsNumeric ? false : !value.includes(compareTo);
								break;
							case 'not equal':
								conditionTrue = value != compareTo;
								break;
							case 'is blank':
								conditionTrue = !value;
								break;
							case 'is not blank':
								conditionTrue = !!value;
								break;
							case '>':
								if (dataIsDate) {
									var cmpD = asDate(compareTo);
									if (cmpD) conditionTrue = dataIsDate.getTime() > cmpD.getTime();
								} else if (dataIsNumeric) {
									conditionTrue = parseFloat(value) > parseFloat(compareTo);
								}
								break;
							case '<':
								if (dataIsDate) {
									var cmpD = asDate(compareTo);
									if (cmpD) conditionTrue = dataIsDate.getTime() < cmpD.getTime();
								} else if (dataIsNumeric) {
									conditionTrue = parseFloat(value) < parseFloat(compareTo);
								}
								break;
							case '>=':
								if (dataIsDate) {
									var cmpD = asDate(compareTo);
									if (cmpD) conditionTrue = dataIsDate.getTime() >= cmpD.getTime();
								} else if (dataIsNumeric) {
									conditionTrue = parseFloat(value) >= parseFloat(compareTo);
								}
								break;
							case '<=':
								if (dataIsDate) {
									var cmpD = asDate(compareTo);
									if (cmpD) conditionTrue = dataIsDate.getTime() <= cmpD.getTime();
								} else if (dataIsNumeric) {
									conditionTrue = parseFloat(value) <= parseFloat(compareTo);
								}
								break;
							case 'between':
								if (dataIsDate) {
									var startD = asDate(compareTo);
									var endD = asDate(compareTo2);
									if (startD && endD) conditionTrue = dataIsDate.getTime() >= startD.getTime() && dataIsDate.getTime() <= endD.getTime();
								} else if (dataIsNumeric) {
									conditionTrue = parseFloat(value) >= parseFloat(compareTo) && parseFloat(value) <= parseFloat(compareTo2);
								}
								break;
							case 'range':
								if (dataIsDate) {
									var { start, end } = getDateRange(compareTo, compareTo2);
									var afterStart = !start || dataIsDate.getTime() >= start.getTime();
									var beforeEnd = !end || dataIsDate.getTime() <= end.getTime();
									conditionTrue = afterStart && beforeEnd;
								}
								break;
						}

						if (conditionTrue) {
							r._backColor = c.backColor;
							r._fontColor = c.fontColor;
							r._fontBold = c.fontBold;
						}
					});

					return r.FormattedValue;
				});
				function formatValue(val, r) {
					let style = '';
					const bgColor = r._backColor != null ? r._backColor : (ko.isObservable(r.backColor) ? r.backColor() : null);
					if (bgColor) {
						style += `background-color:${bgColor};`;
					}
					const fontColor = r._fontColor != null ? r._fontColor : (ko.isObservable(r.fontColor) ? r.fontColor() : null);
					if (fontColor) {
						style += `color:${fontColor};`;
					}
					const isBold = r._fontBold != null ? r._fontBold : (ko.isObservable(r.fontBold) ? r.fontBold() : false);
					if (isBold) {
						style += `font-weight:bold;`;
					}
					const align = ko.isObservable(r.fieldAlign) ? r.fieldAlign() : null;
					if (align) {
						style += `text-align:${align};`;
					}
					const width = r.fieldWidth ? ko.unwrap(r.fieldWidth) : null;
					if (width) {
						style += `display:inline-block;width:${width};white-space:normal;overflow-wrap:break-word;`;
					}
					if (!style) return val;
					return `<span style="${style}">${val}</span>`;
				}

				if (self.ReportType()=='Html' && columns[i]) {
					const col = columns[i];
					const selectedField = ko.utils.arrayFirst(self.SelectedFields(), f => {
						if (
							f.fieldId != null &&
							col.fieldId != null &&
							f.fieldId !== 0 &&
							col.fieldId !== 0
						) {
							return f.fieldId === col.fieldId;
						}
						if (f.dbField && col.SqlField) {
							return (
								f.dbField === col.SqlField ||
								col.SqlField.includes(`(${f.dbField})`)
							);
						}
						if (f.fieldName && col.ColumnName) {
							return f.fieldName === col.ColumnName;
						}
						return false;
					});
					const isSuppressed = outerGroupIndicesToSuppress && outerGroupIndicesToSuppress.has(i);
					const val = isSuppressed ? '' : ko.unwrap(r.formattedVal || r.Value || '');
					const formattedVal = isSuppressed ? '' : formatValue(val, r);
					if (selectedField) {
						const placeholderKey = selectedField.selectedFieldName();
						renderedHtml = renderedHtml.replaceAll(`{{${placeholderKey}}}`, formattedVal);
					}
					else {
						let tableName = 'Custom';
						if (col.SqlField && col.SqlField.startsWith('[')) {
							const match = col.SqlField.match(/^\[([^\]]+)\]\.\[([^\]]+)\]/);
							if (match) {
								tableName = match[1];
							}
						}
						const placeholderKey = `${tableName} > ${col.fieldName}`.trim();
						renderedHtml = renderedHtml.replaceAll(`{{${placeholderKey}}}`, formattedVal);
					}

				}

				if (self.ReportType() == 'Html' && ko.isComputed(r.formattedVal)) {
					r.formattedVal.dispose();
					r.formattedVal = null;
				}

			});
			// Replace subreport placeholders with container divs
			if (self.ReportType() == 'Html') {				
				var findSubReport = function (name) {
					var decoded = decodeHtmlEntities(name);
					return self.subReports().find(function (s) { return s.name === decoded || s.name === name; });
				};
				// Replace the full placeholder div (including wrapper) or just the {{subreport:...}} tag
				renderedHtml = renderedHtml.replace(/<div[^>]*class="subreport-placeholder"[^>]*>[\s\S]*?\{\{subreport:([^}]+)\}\}[\s\S]*?<\/div>/g, function (match, name) {
					var sr = findSubReport(name);
					if (sr) {
						return '<div class="subreport-inline-container" data-subreport-report-id="' + sr.reportId + '" data-subreport-field-id="' + (sr.fieldId || 0) + '" data-subreport-row="' + rowIndex + '"></div>';
					}
					return '';
				});
				// Fallback: replace any remaining bare {{subreport:...}} tags
				renderedHtml = renderedHtml.replace(/\{\{subreport:([^}]+)\}\}/g, function (match, name) {
					var sr = findSubReport(name);
					if (sr) {
						return '<div class="subreport-inline-container" data-subreport-report-id="' + sr.reportId + '" data-subreport-field-id="' + (sr.fieldId || 0) + '" data-subreport-row="' + rowIndex + '"></div>';
					}
					return '';
				});
			}
			renderedHtml = renderedHtml.replace(/\{\{[^}]+>[^}]+\}\}/g, "");
			// Strip summernote tableresize plugin handles from rendered HTML
			renderedHtml = renderedHtml.replace(/<div[^>]*class="resize-(?:col|row|corner)"[^>]*><\/div>/g, "");
			renderedHtml = renderedHtml.replace(/<div[^>]*style="[^"]*cursor:\s*(?:col|row)-resize[^"]*"[^>]*>[\s\S]*?<\/div>/g, "");

			return renderedHtml;
		}
		if (self.useStoredProc()) {
			var procOrder = _.sortBy(_.map(result.ReportData.Columns, function (c, i) {
				var p = _.findIndex(self.SelectedFields(), function (x) { return matchColumnName(x.procColumnName, c.ColumnName); });
				return { i: i, p: p < 0 ? Infinity : p };
			}), 'p');
			var procReorder = function (arr) { return _.map(procOrder, function (o) { return arr[o.i]; }); };
			result.ReportData.Columns = procReorder(result.ReportData.Columns);
			_.forEach(result.ReportData.Rows, function (r) { r.Items = procReorder(r.Items); });
		}
		self.ReportColumns(result.ReportData.Columns);
		var altPivotIdx = _.findIndex(self.SelectedFields(), function (f) { return f.selectedAggregate() == 'Pivot'; });
		if (altPivotIdx >= 0 && self.appSettings.useAltPivot && !self.IncludeColumnTotal()) {
			var altValueFields = self.SelectedFields().slice(altPivotIdx + 1);
			var keepCols = _.map(result.ReportData.Columns, function (c, i) {
				return i == 0 || !_.some(altValueFields, function (f) { return f.fieldName == c.ColumnName || ko.unwrap(f.fieldLabel) == c.ColumnName; });
			});
			var keepCol = function (x, i) { return keepCols[i]; };
			result.ReportData.Columns = _.filter(result.ReportData.Columns, keepCol);
			_.forEach(result.ReportData.Rows, function (r) { r.Items = _.filter(r.Items, keepCol); });
		}

		processCols(result.ReportData.Columns);
		if (self.useStoredProc()) {
			result.ReportData.Columns = _.filter(result.ReportData.Columns, function (x) { return x.hideStoredProcColumn == false; });
		}
		var validFieldNames = _.map(result.ReportData.Columns, 'SqlField');
		result.ReportData.IsDrillDown = ko.observable(false);
		result.ReportData.IsSubReport = ko.observable(self.ReportMode() == 'subreport');
		result.ReportData.SubReportId = self.ReportID();
		result.ReportData.CanExpandOption = ko.computed(function () { return self.ShowExpandOption(); });
		result.ReportData.comparisonLabel = self.AdditionalSeries().length > 0 ? self.AdditionalSeries()[0].Value() : 'Prior Period';
		result.ReportData.calculateRate = function () {
			if (result.ReportData.Rows.length <= 1) return null;
			var currentValue = parseFloat(result.ReportData.Rows[0].Items[0].Value) || 0;
			var nextValue = parseFloat(result.ReportData.Rows[1].Items[0].Value) || 0;
			if (nextValue === 0) return null; // Avoid division by zero
			return (((currentValue - nextValue) / nextValue) * 100).toFixed(1);
		};
		result.ReportData.formatKpiValue = function (value, formattedVal) {
			let settings = self.kpiSettings();
			if (isNaN(value)) return formattedVal;
			let v = Number(value);
			let symbol = settings.currencySymbol();
			let pattern = settings.customFormat();
			if (settings.numberFormat() === "custom" && pattern) {
				return applyCustomFormat(v, pattern);
			}
			const useCurrency = settings.numberFormat() === "currency";
			let kpiCol = result.ReportData.Columns[0];
			let dp = kpiCol && ko.unwrap(kpiCol.decimalPlaces);
			dp = dp === null || dp === undefined || dp === '' || isNaN(dp) ? null : Math.max(0, Math.min(20, parseInt(dp)));
			const fmt = function (n) { return dp === null ? n.toLocaleString() : n.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp }); };
			if (settings.shortFormat() === "thousand") {
				v = v / 1000;
				return (useCurrency ? (symbol + " ") : "") + fmt(v) + "K";
			}
			if (settings.shortFormat() === "million") {
				v = v / 1000000;
				return (useCurrency ? (symbol + " ") : "") + fmt(v) + "M";
			}
			if (settings.shortFormat() === "billion") {
				v = v / 1000000000;
				return (useCurrency ? (symbol + " ") : "") + fmt(v) + "B";
			}
			if (useCurrency) {
				return symbol + " " + fmt(v);
			}
			return fmt(v);
		};

		if (self.ReportType() == 'Single' && self.kpiSettings() && Object.keys(self.kpiSettings()).length > 0) {
			result.ReportData.FontSize = ko.observable(self.kpiSettings()?.fontSize() + "px");
			result.ReportData.Alignment = ko.observable(self.kpiSettings()?.alignment());
			result.ReportData.VerticalAlignment = ko.observable(self.kpiSettings()?.verticalAlignment());
			result.ReportData.FontColor = ko.observable(self.kpiSettings()?.fontColor());
			result.ReportData.BackColor = ko.observable(self.kpiSettings()?.backColor());
			result.ReportData.PositiveColor = ko.observable(self.kpiSettings()?.positiveColor());
			result.ReportData.NegativeColor = ko.observable(self.kpiSettings()?.negativeColor());
			result.ReportData.NumberFormat = ko.observable(self.kpiSettings()?.numberFormat());
			result.ReportData.ShortFormat = ko.observable(self.kpiSettings()?.shortFormat());
			result.ReportData.CurrencySymbol = ko.observable(self.kpiSettings()?.currencySymbol());
		} else {
			result.ReportData.BackColor = ko.observable(self.tableSettings().backColor);
			result.ReportData.canFormatTable = function () { return self.CanEdit(); };
			result.ReportData.openHeaderStyle = function (event) { self.openHeaderStyle(event); };
			result.ReportData.headerStyle = self.headerStyle;
			result.ReportData.headerBorderCss = self.headerBorderCss;
			var fieldForColumn = function (col) {
				return _.find(self.SelectedFields(), function (f) { return col.fieldId && f.fieldId === col.fieldId; })
					|| _.find(self.SelectedFields(), function (f) { return f.fieldName === col.fieldName; });
			};
			result.ReportData.aggregateOptionsFor = function (col) {
				if (!self.AggregateReport() || self.useStoredProc() || !self.CanEdit()) return [];
				var field = fieldForColumn(col);
				return field && field.fieldAggregate ? field.fieldAggregate : [];
			};
			result.ReportData.aggregateFor = function (col) {
				var field = fieldForColumn(col);
				return field && field.selectedAggregate ? field.selectedAggregate() : '';
			};
			result.ReportData.changeAggregate = function (col, value) {
				var field = fieldForColumn(col);
				if (!field || !field.selectedAggregate || field.selectedAggregate() === value) return;
				field.selectedAggregate(value);
				self.markFormatDirty();
				self.runWithoutSaving();
			};
			result.ReportData.lastHeaderIndex = function () {
				return _.findLastIndex(result.ReportData.Columns, function (c) { return !ko.unwrap(c.outerGroup); });
			};
		}
		var lastOuterGroupKey = null;
		var outerGroupPlaceholderKeys = [];
		if (self.ReportType() == 'Html' && self.OuterGroupColumns().length > 0) {
			var _ogColIdxSet = new Set(self.OuterGroupColumns().map(function(gc) { return gc.fieldIndex; }));
			_.forEach(result.ReportData.Columns, function(col, i) {
				if (!_ogColIdxSet.has(i)) return;
				var _sf = ko.utils.arrayFirst(self.SelectedFields(), function(f) {
					if (f.fieldId != null && col.fieldId != null && f.fieldId !== 0 && col.fieldId !== 0)
						return f.fieldId === col.fieldId;
					if (f.dbField && col.SqlField)
						return f.dbField === col.SqlField || col.SqlField.includes('(' + f.dbField + ')');
					if (f.fieldName && col.ColumnName)
						return f.fieldName === col.ColumnName;
					return false;
				});
				if (_sf) {
					outerGroupPlaceholderKeys.push(_sf.selectedFieldName());
				} else {
					var _tbl = 'Custom';
					if (col.SqlField && col.SqlField.startsWith('[')) {
						var _m = col.SqlField.match(/^\[([^\]]+)\]\.\[([^\]]+)\]/);
						if (_m) _tbl = _m[1];
					}
					outerGroupPlaceholderKeys.push((_tbl + ' > ' + col.fieldName).trim());
				}
			});
		}

		var outerGroupInTableRow = false;
		if (outerGroupPlaceholderKeys.length > 0) {
			var _ogRow = decodeHtmlEntities(self.reportHtml()).match(/html-report-table-standard[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/i);
			outerGroupInTableRow = !!_ogRow && outerGroupPlaceholderKeys.some(function (k) { return _ogRow[1].indexOf('{{' + k + '}}') >= 0; });
		}
		var htmlHeader = "", htmlFooter = "";
		if (self.ReportType() == 'Html') {
			var _fhFull = decodeHtmlEntities(self.reportHtml());
			var _fhParts = _fhFull.split("{{headerbreak}}");
			htmlHeader = _fhParts.length > 1 ? _fhParts[0] : "";
			var _fhRest = _fhParts.length > 1 ? _fhParts[1] : _fhParts[0];
			_fhParts = _fhRest.split("{{footerbreak}}");
			htmlFooter = _fhParts.length > 1 ? _fhParts[1] : "";
		}
		var outerGroupLevelCols = self.ReportType() == 'Html' ? _.sortBy(self.OuterGroupColumns(), 'fieldIndex') : [];
		var lastOuterGroupValues = null;
		if (outerGroupLevelCols.length > 0) {
			var groupedRows = [];
			var groupRowsByLevel = function (list, depth) {
				if (depth >= outerGroupLevelCols.length) { _.forEach(list, function (r) { groupedRows.push(r); }); return; }
				var idxCol = outerGroupLevelCols[depth].fieldIndex, buckets = [], byValue = {};
				_.forEach(list, function (r) {
					var key = '$' + (r.Items[idxCol] ? r.Items[idxCol].FormattedValue : '');
					if (!byValue[key]) { byValue[key] = []; buckets.push(byValue[key]); }
					byValue[key].push(r);
				});
				_.forEach(buckets, function (b) { groupRowsByLevel(b, depth + 1); });
			};
			groupRowsByLevel(result.ReportData.Rows, 0);
			result.ReportData.Rows = groupedRows;
		}
		_.forEach(result.ReportData.Rows, function (e, idx) {
			e.DrillDownData = ko.observable(null);
			e.pager = new pagerViewModel({ pageSize: self.DefaultPageSize() });
			e.sql = "";
			e.connectKey = "";
			e.changeSort = function (sort) {
				e.pager.changeSort(sort);
				e.execute();
				return false;
			};
			e.isExpanded = ko.observable(false);
			e.execute = function () {
				if (e.sql == '') return;
				e.DrillDownData(null);
				ajaxcall({
					url: options.execReportUrl,
					type: "POST",
					data: JSON.stringify({
						reportSql: e.sql,
						connectKey: e.connectKey,
						reportType: 'List',
						pageNumber: e.pager.currentPage(),
						pageSize: e.pager.pageSize(),
						sortBy: e.pager.sortColumn() || '',
						desc: e.pager.sortDescending() || false,
						reportSeries: reportSeries || '',
						pivotColumn: '',
						pivotFunction: '',
						reportData: '',
						SubTotalMode: false,
						includeColumnTotal: self.IncludeColumnTotal(),
						adminMode: self.adminMode(),
					}),
					noBlocking: true
				}).done(function (ddData) {
					if (ddData.d) { ddData = ddData.d; }
					if (ddData.result) { ddData = ddData.result; }
					ddData.ReportData.IsDrillDown = ko.observable(true);
					ddData.ReportData.CanExpandOption = ko.computed(function () { return self.ShowExpandOption(); });
					ddData.ReportData.ReportSql = formatReportCode(ddData.ReportSql);
					if (ddData.HasError) {
						toastr.error(ddData.Exception || 'Error occured in drill down');
						e.isExpanded(false);
						return;
					}
					self.ReportColumns(ddData.ReportData.Columns);
					processCols(ddData.ReportData.Columns, true);
					_.forEach(ddData.ReportData.Rows, function (dr) {
						processRow(dr.Items, ddData.ReportData.Columns);
					});

					self.ChartDrillDownData(e);
					e.DrillDownData(ddData.ReportData);
					e.pager.totalRecords(ddData.Pager.TotalRecords);
					e.pager.pages(ddData.Pager.TotalPages);
				});
			};

			e.expand = function (index) {
				var i = 0;
				var isComparison = false;
				var seriesCount = self.AdditionalSeries().length;
				var allSqlQueries = '';
				var promises = [];
				e.DrillDownData(null);
				do {
					if (i > 0) {
						isComparison = true;
					}

					// load drill down data
					promises.push(ajaxcall({
						url: options.runReportApiUrl,
						type: "POST",
						data: JSON.stringify({
							method: "/ReportApi/RunDrillDownReport",
							SaveReport: false,
							ReportJson: JSON.stringify(self.BuildReportData(e.Items,isComparison, i - 1)),
							adminMode: self.adminMode(),
							SubTotalMode: false
						}),
						noBlocking: true
					}).done(function (ddResult) {
						if (ddResult.d) { ddResult = ddResult.d; }
						if (ddResult.result) { ddResult = ddResult.result; }
						e.connectKey = ddResult.connectKey;
						self.expandSqls.push({ index: index, sql: e.sql });

						allSqlQueries = allSqlQueries + (allSqlQueries ? ',' : '') + ddResult.sql;
					}));
					i++;
				}
				while (i < seriesCount + 1);
				$.when.apply($, promises).done(function () {
					e.sql = allSqlQueries;
					e.execute();
				});

				e.isExpanded(true);
			};

			e.pager.currentPage.subscribe(function () {
				e.execute();
			});
			e.collapse = function () {
				e.isExpanded(false);
			};

			e.toggle = function () {
				if (e.isExpanded()) e.collapse(); else e.expand();
			};

			e.exportExcel = function () {
				self.sendExport("DownloadExcel", {
					adminMode: self.adminMode(),
					reportSql: e.sql,
					connectKey: self.currentConnectKey(),
					reportName: 'Sub Report for ' + self.ReportName(),
					allExpanded: false,
					expandSqls: e.sql,
					chartData: '',
					columnDetails: self.getColumnDetails(),
					includeSubTotals: false,
					includeColumnTotals: false,
					pivot: false,
					pivotColumn: '',
					pivotFunction: '',
					onlyAndGroupInColumnDetail: null,
					isSubReport: true					
				}, 'xlsx');
			}

			if (self.useStoredProc()) {
				e.Items = _.filter(e.Items, function (x) { return _.includes(validFieldNames, x.Column.SqlField); });
			}
			var subReportsRanUnsorted = ko.observableArray([]);
			e.subReportsRan = ko.computed(function() {
				return subReportsRanUnsorted().slice().sort(function(a, b) {
					return (a._subReportOrder || 0) - (b._subReportOrder || 0);
				});
			});
			e.nonInlineSubReports = ko.computed(function () {
				return e.subReportsRan().filter(function (sr) { return !sr._isInline; });
			});
			var outerGroupIndicesToSuppress = null;
			var outerGroupLevel = null;
			if (self.ReportType() == 'Html' && self.OuterGroupColumns().length > 0) {
				var outerGroupCols = self.OuterGroupColumns();
				var groupKey = outerGroupCols.map(function(gc) {
					return e.Items[gc.fieldIndex] ? e.Items[gc.fieldIndex].FormattedValue : '';
				}).join('||');
				if (groupKey === lastOuterGroupKey) {
					outerGroupIndicesToSuppress = new Set(outerGroupCols.map(function(gc) { return gc.fieldIndex; }));
				}
				lastOuterGroupKey = groupKey;
				var levelValues = outerGroupLevelCols.map(function (gc) { return e.Items[gc.fieldIndex] ? e.Items[gc.fieldIndex].FormattedValue : ''; });
				outerGroupLevel = 0;
				if (lastOuterGroupValues) {
					outerGroupLevel = levelValues.length;
					for (var lv = 0; lv < levelValues.length; lv++) {
						if (levelValues[lv] !== lastOuterGroupValues[lv]) { outerGroupLevel = lv; break; }
					}
				}
				lastOuterGroupValues = levelValues;
			}
			e.Items.__isFirstRow = idx === 0;
			e.Items.__rowIndex = idx;
			e.Items.__isLastRow = idx === result.ReportData.Rows.length - 1;
			e.renderedHtml = processRow(e.Items, result.ReportData.Columns, subReportsRanUnsorted, outerGroupIndicesToSuppress, outerGroupLevel);
		});

		if (result.ReportData.Rows.length > 0 && self.ReportType() == 'Html') {
			let first = result.ReportData.Rows[0];
			if (first.renderedHtml && first.renderedHtml.indexOf("html-report-table-standard") >= 0 && (self.OuterGroupColumns().length === 0 || outerGroupInTableRow)) {
				let match = first.renderedHtml.match(/(<table[\s\S]*?<thead[\s\S]*?<\/thead>\s*<tbody>)([\s\S]*?)(<\/tbody>\s*<\/table>)/i);
				if (match) {
					const tableHeader = match[1];
					const tableFooter = match[3];
					let allRows = result.ReportData.Rows.map(r => r.renderedHtml)
						.join("")
						.replace(tableHeader, "")
						.replace(tableFooter, "");
					first.renderedHtml = tableHeader + allRows + tableFooter;
					// clear the others
					for (let i = 1; i < result.ReportData.Rows.length; i++) {
						result.ReportData.Rows[i].renderedHtml = "";
					}
				}
			}
			else if (first.renderedHtml && first.renderedHtml.indexOf("html-report-table-transposed") >= 0) {
				first.renderedHtml = first.renderedHtml.replace(
					/([\s\S]*?)(<table[^>]*class="[^"]*html-report-table-transposed[^"]*"[^>]*>)([\s\S]*?)(<\/table>)([\s\S]*)/i,
					function (_m, before, tableOpen, inside, tableClose, after) {
						const tbodyMatch = inside.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
						const rowsOnly = tbodyMatch ? tbodyMatch[1] : inside;
						let trs = rowsOnly.match(/<tr[\s\S]*?<\/tr>/gi) || [];
						let footerHtml = "";

						for (let i = 1; i < result.ReportData.Rows.length; i++) {
							const extra = result.ReportData.Rows[i].renderedHtml || "";
							const extraTds = extra.match(/<td[^>]*>[\s\S]*?<\/td>/gi) || [];
							if (extraTds.length) {
								trs = trs.map((tr, idx) => tr.replace(/<\/tr>$/i, (extraTds[idx] || "") + "</tr>"));
							}
							if (i === result.ReportData.Rows.length - 1) {
								const afterMatch = extra.match(/<\/table>([\s\S]*)$/i);
								if (afterMatch) footerHtml = afterMatch[1];
							}
							result.ReportData.Rows[i].renderedHtml = "";
						}

						let stitchedTable;
						if (tbodyMatch) {
							const stitchedInside = inside.replace(/<tbody[^>]*>[\s\S]*?<\/tbody>/i, `<tbody>${trs.join("")}</tbody>`);
							stitchedTable = tableOpen + stitchedInside + tableClose;
						} else {
							stitchedTable = tableOpen + trs.join("") + tableClose;
						}

						stitchedTable = stitchedTable.replace(/<td><b>([\s\S]*?)<\/b><\/td>/gi, '<td class="sticky-col"><b>$1</b></td>');
						return before + stitchedTable + footerHtml + after;
					}
				);
			}
			else if (first.renderedHtml && first.renderedHtml.indexOf("html-report-table-grouped") >= 0) {
				// Robust parsing: don't rely on <tbody> tags
				var _ppThead = first.renderedHtml.match(/<thead[\s\S]*?<\/thead>/i);
				var _ppTblEnd = first.renderedHtml.lastIndexOf('</table>');
				if (_ppThead && _ppTblEnd > 0) {
					var _ppThIdx = first.renderedHtml.indexOf(_ppThead[0]) + _ppThead[0].length;
					var ppTableTop = first.renderedHtml.substring(0, _ppThIdx) + '<tbody>';
					var ppTableBot = '</tbody></table>';

					// Collect all rendered HTML and strip the table wrapper from the first row
					var ppAllHtml = result.ReportData.Rows.map(function(r) { return r.renderedHtml || ''; }).join('');
					var ppOrigTop = first.renderedHtml.substring(0, _ppThIdx);
					ppAllHtml = ppAllHtml.replace(ppOrigTop, '');
					ppAllHtml = ppAllHtml.replace(/<\/?tbody[^>]*>/gi, '');
					ppAllHtml = ppAllHtml.replace(/<\/table>/i, '');

					// Split by group breaks to create separate tables per group
					var groupChunks = ppAllHtml.split('<!-- outer-group-break -->');
					var combinedTables = groupChunks.map(function(chunk, idx) {
						chunk = chunk.trim();
						if (!chunk) return '';
						var top = idx === 0 ? ppTableTop : ppTableTop.replace('<table ', '<table style="margin-top:10px;" ');
						return top + chunk + ppTableBot;
					}).join('\n');

					first.renderedHtml = combinedTables;
					for (var _ri = 1; _ri < result.ReportData.Rows.length; _ri++) {
						result.ReportData.Rows[_ri].renderedHtml = '';
					}
				}
			}
			else if (self.OuterGroupColumns().length > 0) {
				// Outer-group stitching: combine every row's rendered HTML into a
				// single block on the first row (same pattern as table-standard).
				var _allHtml = result.ReportData.Rows.map(function(r) { return r.renderedHtml || ''; }).join('');
				result.ReportData.Rows[0].renderedHtml = _allHtml;
				for (var _ri = 1; _ri < result.ReportData.Rows.length; _ri++) {
					result.ReportData.Rows[_ri].renderedHtml = '';
				}
			}
		}

		if (self.ReportType() == 'Html' && result.ReportData.Rows.length > 0 && (htmlHeader || htmlFooter)) {
			var _firstNonEmpty = null, _lastNonEmpty = null;
			for (var _ri = 0; _ri < result.ReportData.Rows.length; _ri++) {
				if (result.ReportData.Rows[_ri].renderedHtml) {
					if (!_firstNonEmpty) _firstNonEmpty = result.ReportData.Rows[_ri];
					_lastNonEmpty = result.ReportData.Rows[_ri];
				}
			}
			if (_firstNonEmpty && htmlHeader) _firstNonEmpty.renderedHtml = htmlHeader + _firstNonEmpty.renderedHtml;
			if (_lastNonEmpty && htmlFooter) _lastNonEmpty.renderedHtml = _lastNonEmpty.renderedHtml + htmlFooter;
		}
		
		function computeSpan(node) {
			let keys = Object.keys(node.children);
			if (keys.length === 0) {
				node.colspan = 1;
				node.rowspan = 1;
				return 1;
			}

			let colspan = 0;
			keys.forEach(k => {
				colspan += computeSpan(node.children[k]);
			});

			node.colspan = colspan;
			node.rowspan = 1;
			return colspan;
		}
		function buildHeaderTree(columns) {
			let root = { children: {}, depth: 0 };

			columns.forEach(col => {
				let parts = col.raw.split('|');
				let node = root;
				let path = '';

				parts.forEach((p, idx) => {
					path = path === '' ? p : path + '|' + p;
					if (!node.children[path]) {
						node.children[path] = { children: {}, depth: idx + 1 };
					}
					node = node.children[path];
				});
			});

			return root;
		}

		function treeDepth(node) {
			return _.max([0].concat(_.map(node.children, function (c) { return 1 + treeDepth(c); })));
		}

		function generateHeaderRows(node, level, rows, columns, depth, groupIndex = -1) {
			let keys = Object.keys(node.children);
			if (keys.length && !rows[level]) rows[level] = [];

			keys.forEach((fullKey, idx) => {
				let child = node.children[fullKey];
				let parts = fullKey.split('|');
				let key = parts[parts.length - 1];
				let nextGroup = (Object.keys(child.children).length > 0 && level === 0) ? idx : groupIndex;

				let col = columns.find(c => c.raw === fullKey) || {};
				let lbl = col.label && col.label.trim() !== "" ? col.label : key;

				rows[level].push({
					label: lbl,
					style: pivotHeaderStyle(col.column),
					colspan: child.colspan,
					rowspan: Object.keys(child.children).length ? 1 : (depth - level),
					group: nextGroup
				});

				generateHeaderRows(child, level + 1, rows, columns, depth, nextGroup);
			});
		}

		function pivotHeaderStyle(column) {
			const own = function (key) { return column ? ko.unwrap(column[key]) : ''; };
			const fieldAlign = own('fieldAlign') !== 'Auto' ? own('fieldAlign') : '';
			const styles = {
				'background-color': own('headerBackColor') || self.headerStyle.backColor(),
				'color': own('headerFontColor') || self.headerStyle.fontColor(),
				'text-align': own('headerAlign') || fieldAlign || self.headerStyle.align(),
				'font-weight': own('headerFontBold') || self.headerStyle.bold() ? 'bold' : ''
			};
			return _.map(styles, function (v, k) { return v ? k + ':' + _.escape(v) + ';' : ''; }).join('');
		}

		function renderPivotHeaders(columns, tableId, theadElement) {
			let thead = theadElement || document.getElementById('report-table-head' + tableId);
			if (!thead) return;

			columns.forEach(c => {
				if (!c.label || c.label.indexOf('|') >= 0) {
					let parts = c.raw.split('|');
					c.label = parts[parts.length - 1];
				}
			});

			const rowFieldCount = columns.findIndex(c => c.raw.indexOf('|') >= 0);
			const rowFields = columns.slice(0, rowFieldCount);
			const pivotColumns = columns.slice(rowFieldCount);
			const firstTotalColumn = pivotColumns.find(c => c.raw.startsWith("Total|"));
			const tree = buildHeaderTree(pivotColumns);
			computeSpan(tree);

			let headerRows = [];
			generateHeaderRows(tree, 0, headerRows, pivotColumns, treeDepth(tree));

			let html = '';
			html += '<tr>';

			rowFields.forEach(f => {
				html += `<th style="${pivotHeaderStyle(f.column)}" rowspan="${headerRows.length}">${f.label}</th>`;
			});

			headerRows[0].forEach(cell => {
				let border = `style="${cell.style}${cell.label === "Total" ? 'border-left:2px solid;' : ''}"`;
				let cls = cell.group >= 0 ? `class="pivot-group-${cell.group}"` : '';
				html += `<th ${cls} ${border} colspan="${cell.colspan}" rowspan="${cell.rowspan}">${cell.label}</th>`;
			});

			html += '</tr>';

			for (let r = 1; r < headerRows.length; r++) {
				html += '<tr>';

				headerRows[r].forEach(cell => {
					const isLeafTotalCell =
						cell.label !== "" &&
						firstTotalColumn &&
						firstTotalColumn.raw.endsWith("|" + cell.label);

					let border = `style="${cell.style}${isLeafTotalCell ? 'border-left:2px solid;' : ''}"`;
					let cls = cell.group >= 0 ? `class="pivot-group-${cell.group}"` : '';

					html += `<th ${cls} ${border} colspan="${cell.colspan}" rowspan="${cell.rowspan}">${cell.label}</th>`;
				});

				html += '</tr>';
			}

			thead.innerHTML = html;
		}

		function renderTable(data, colspan) {
			var tableBody, tableHead;
			// If this VM (or its parent) is in active design / live preview mode,
			// scope DOM lookups to the live-preview-area to avoid hitting the
			// hidden duplicate instances rendered in the report-view container.
			var inLivePreview = self.activeDesign() || (self._parentVM && self._parentVM.activeDesign && self._parentVM.activeDesign());
			if (inLivePreview) {
				var modal = document.querySelector('.modal.show .live-preview-area');
				if (modal) {
					tableBody = modal.querySelector('[id="report-table-body' + self.ReportID() + '"]');
					tableHead = modal.querySelector('[id="report-table-head' + self.ReportID() + '"]');
				}
			}
			if (!tableBody || !tableHead) {
				var ownTable = function (prefix) {
					var els = document.querySelectorAll('[id="' + prefix + self.ReportID() + '"][data-table-uid="' + self._chartUid + '"]');
					return _.find(els, function (el) { return !el.closest('.live-preview-area'); }) || els[0] || null;
				};
				if (!tableBody) tableBody = ownTable('report-table-body');
				if (!tableHead) tableHead = ownTable('report-table-head');
			}
			if (!tableBody) tableBody = document.getElementById('report-table-body' + self.ReportID());
			if (!tableHead) tableHead = document.getElementById('report-table-head' + self.ReportID());

			if (tableHead && data.length > 0 && self.hasPivotColumn()) {
				const columns = data[0].Items.map(x => {
					const raw = x.Column.ColumnName;
					const label = (typeof x.Column.fieldLabel === "function" ? x.Column.fieldLabel() ?? "" : "").trim();

					return {
						raw: raw,
						column: _.find(result.ReportData.Columns, function (c) { return c.ColumnName === raw; }),
						label: label !== "" ? label : raw    
					};
				});

				renderPivotHeaders(columns, self.ReportID(), tableHead);
			}

			if (tableBody) {
				let rowsHTML = '';

				const allColumns = data.length > 0
					? data[0].Items.map(x => x.Column.ColumnName)
					: [];

				const firstTotalColumn = allColumns.find(c => c.startsWith("Total|"));
				const rowTotalCol = "Row Total";

				data.forEach((row, rowIndex) => {

					const isGrandTotalRow =
						row.Items.some(x => x.Column.ColumnName === rowTotalCol);

					rowsHTML += `<tr${isGrandTotalRow ? ' style="border-top:2px solid #000;"' : ''}>`;

					row.Items.forEach(item => {
						const colName = item.Column.ColumnName;

						const isColumnTotal = colName.startsWith("Total|");
						const isFirstTotal = colName === firstTotalColumn;
						const isRowTotalCell = colName === rowTotalCol;

						let isTotalCell = isColumnTotal || isRowTotalCell;

						let leftBorder = '';
						if (isFirstTotal) leftBorder = 'border-left:2px solid;';

						const ownAlign = item.fieldAlign() && item.fieldAlign() !== 'Auto' ? item.fieldAlign() : '';
						const rowBorderCss = self.rowBorderCss();
						let tdStyle = `
							style="
								background-color:${item._backColor ?? (self.cellBack(item, rowIndex) || '')};
								color:${item._fontColor ?? (self.cellFont(item, rowIndex) || '')};
								font-weight:${isTotalCell ? 'bold' : (item.fontBold() || item._fontBold) ? 'bold' : 'normal'};
								text-align:${ownAlign || self.rowAlign() || (item.Column.IsNumeric ? 'right' : 'left')};
								width:${ko.unwrap(item.fieldWidth())};
								text-wrap:${ko.unwrap(item.fieldWidth()) ? 'wrap' : 'nowrap'};
								${rowBorderCss ? 'border:' + rowBorderCss + ';' : ''}
								${leftBorder}
							"
						`;

						if (item.LinkTo) {
							rowsHTML += `<td ${tdStyle}>
								<a href="${sanitizeLinkHref(item.LinkTo)}" target="_blank">${item.formattedVal()}</a>
							</td>`;
						} else {
							rowsHTML += `<td ${tdStyle}>${item.formattedVal()}</td>`;
						}
					});
					rowsHTML += '</tr>';
				});

				tableBody.innerHTML = rowsHTML || `<tr><td colspan="${colspan}">No records found</td></tr>`;
				self.updateTable();
			}
		}

		function rowItemsContainGrandTotal(items) {
			return items.some(x => x.Column.ColumnName === "Row Total");
		}

		reportResult.ReportData(result.ReportData);

		if (self._renderTableWatcher) {
			self._renderTableWatcher.dispose();
			self._renderTableWatcher = null;
		}
		if (self.useRenderTable()) {
			renderTable(result.ReportData.Rows, result.ReportData.Columns.length);
			self._renderTableWatcher = ko.computed(function () {
				_.forEach(result.ReportData.Columns, function (c) {
					ko.unwrap(c.headerAlign); ko.unwrap(c.headerBackColor); ko.unwrap(c.headerFontColor); ko.unwrap(c.headerFontBold);
					ko.unwrap(c.fieldAlign); ko.unwrap(c.backColor); ko.unwrap(c.fontColor); ko.unwrap(c.fontBold); ko.unwrap(c.fieldWidth);
				});
				self.rowAlign(); self.rowBorder(); self.rowBorderColor(); self.altRowBackColor(); self.altRowFontColor(); self.rowBackColor(); self.rowFontColor(); self.tableSettings();
				self.headerStyle.backColor(); self.headerStyle.fontColor(); self.headerStyle.align(); self.headerStyle.bold();
				self.activeDesign(); self.isModalOpen();
				return {};
			}).extend({ rateLimit: 50 });
			self._renderTableWatcher.subscribe(function () {
				if (self.useRenderTable() && self.ReportResult().ReportData() === result.ReportData) {
					renderTable(result.ReportData.Rows, result.ReportData.Columns.length);
				}
			});
		}

		self.pager.totalRecords(result.Pager.TotalRecords);
		self.pager.pages(result.Pager.TotalPages);

		self.currentSql(reportSql);
		self.currentConnectKey(connectKey);

		if (result.Warnings) {
			toastr.info('Note: ' + result.Warnings);
		}

		if (self.IncludeSubTotal() && result.PivotTotals) {
			var totals = result.PivotTotals;
			processCols(totals.Columns, true);
			_.forEach(totals.Columns, function (c) {
				var parts = c.ColumnName.split('|');
				if (parts.length > 1) c.fieldLabel = ko.observable(parts.slice(0, -1).join(' - ') + ' - ' + (c.fieldLabel() || _.last(parts)));
			});
			_.forEach(totals.Rows, function (dr) {
				processRow(dr.Items, totals.Columns);
				_.forEach(dr.Items, function (item) {
					item._showInTotalRow = item.Value !== null && item.Value !== '';
					item._aggregate = 'Sum';
				});
			});
			self.ReportResult().SubTotals(totals.Rows);
		}

		if (self.IncludeSubTotal() && self.hasPivotColumn()==false) {
			var loadTotals = function (seriesIndex) {
				var isComparison = seriesIndex >= 0;
				return ajaxcall({
					url: options.runReportApiUrl,
					type: "POST",
					data: JSON.stringify({
						method: "/ReportApi/RunReport",
						SaveReport: false,
						ReportJson: JSON.stringify(self.BuildReportData([], isComparison, seriesIndex)),
						adminMode: self.adminMode(),
						SubTotalMode: true,
						reportData: '',
						pivotColumn: '',
						pivotFunction: '',
						useAltPivot: self.appSettings.useAltPivot
					}),
					noBlocking: self.ReportMode()=='dashboard'
				}).then(function (subtotalsqlResult) {
					if (subtotalsqlResult.d) { subtotalsqlResult = subtotalsqlResult.d; }
					if (subtotalsqlResult.result) { subtotalsqlResult = subtotalsqlResult.result; }
					var pivotData = self.preparePivotData();
					var reportData = pivotData.pivotColumn != null ? self.BuildReportData([], isComparison, seriesIndex) : '';
					return ajaxcall({
						url: options.execReportUrl,
						type: "POST",
						data: JSON.stringify({
							reportSql: subtotalsqlResult.sql,
							connectKey: subtotalsqlResult.connectKey,
							reportType: self.ReportType(),
							pageNumber: 1,
							pageSize: 1,
							sortBy: '',
							desc: false,
							reportSeries: '',
							reportData: pivotData.pivotColumn ? JSON.stringify(reportData) : '',
							SubTotalMode: pivotData.pivotColumn ? true : false,
							includeColumnTotal: self.IncludeColumnTotal(),
							pivotColumn: pivotData.pivotColumn,
							pivotFunction: pivotData.pivotFunction,
							useAltPivot: self.appSettings.useAltPivot,
							adminMode: self.adminMode(),
						}),
						noBlocking: self.ReportMode() == 'dashboard'
					});
				}).then(function (subtotalResult) {
					if (subtotalResult.d) { subtotalResult = subtotalResult.d; }
					return subtotalResult.result || subtotalResult;
				});
			};

			var totalsRun = self._totalsRun = (self._totalsRun || 0) + 1;
			var seriesNames = self.useStoredProc() ? [] : _.map(self.AdditionalSeries(), function (e) { return e.Value(); });
			var requests = [loadTotals(-1)].concat(_.map(seriesNames, function (name, i) { return loadTotals(i); }));
			$.when.apply($, requests).done(function () {
				if (totalsRun !== self._totalsRun) return;
				var results = _.toArray(arguments);
				var totals = results[0].ReportData;
				_.forEach(results.slice(1), function (r, i) {
					_.forEach(r.ReportData.Columns.slice(1), function (c) {
						c.ColumnName = c.ColumnName + ' (' + seriesNames[i] + ')';
						totals.Columns.push(c);
					});
					_.forEach(totals.Rows, function (row, n) {
						var match = r.ReportData.Rows[n];
						_.forEach(match ? match.Items.slice(1) : [], function (item) {
							item.Column.ColumnName = item.Column.ColumnName + ' (' + seriesNames[i] + ')';
							row.Items.push(item);
						});
					});
				});

				processCols(totals.Columns, true);
				_.forEach(totals.Rows, function (dr) {
					processRow(dr.Items, totals.Columns);
					_.forEach(dr.Items, function (item, i) {
						item.Column.fieldLabel = totals.Columns[i].fieldLabel;
						var colName = item.Column.ColumnName;
						var field = _.find(self.SelectedFields(), function (f) {
							return (f.fieldDbName || f.fieldName) === colName;
						});
						if (field) {
							item._showInTotalRow = field.dontSubTotal() == false;								
							item._aggregate = field.totalRowAggregate()
						} else {
							item._showInTotalRow = item.Value !== '';
							item._aggregate = "Sum";
						}
					});
				});

				self.ReportResult().SubTotals(totals.Rows || []);
			});
		}

		setTimeout(function () {
			self.allowTableResize();
		}, 2000);
	}

	self.reportRan = ko.observable(false);
	self.executingReport = false;
	self.ExecuteReport = function () {
		self.executingReport = true;
		self.SaveReport(false);
		self.reportRan(true);
		self.RunReport();
	}
	self.ChartDrillDownData = ko.observable();

	self._queryRun = 0;
	self.ExecuteReportQuery = function (reportSql, connectKey, reportSeries, isPageSizeClick=false, previewOnly=false) {
		if (!reportSql || !connectKey) return;
		self._queryRun++;
		self.currentSql(reportSql);
		self.currentConnectKey(connectKey);
		if (self.isMatrix()) return self.ExecuteMatrixQuery(reportSql, connectKey);
		self.ChartData('');
		var _prevReportData = self.ReportResult().ReportData();
		if (_prevReportData) {
			if (_prevReportData.CanExpandOption && ko.isComputed(_prevReportData.CanExpandOption)) {
				_prevReportData.CanExpandOption.dispose();
			}
			if (_prevReportData.Rows) {
				_.forEach(_prevReportData.Rows, function (row) {
					if (row.subReportsRan && ko.isComputed(row.subReportsRan)) {
						row.subReportsRan.dispose();
					}
					if (row.Items) {
						_.forEach(row.Items, function (r) {
							if (r.formattedVal && ko.isComputed(r.formattedVal)) {
								r.formattedVal.dispose();
								r.formattedVal = null;
							}
						});
					}
				});
			}
		}
			self.ReportResult().ReportData(null);
			self.ReportResult().SubTotals([]);		
		if (self.DontExecuteOnRun() && !self.executingReport) return;
		
		var pivotData = self.preparePivotData();
		var reportData = pivotData.pivotColumn != null ? self.BuildReportData() : '';
		if (!isPageSizeClick) {
			// A saved size missing from the dropdown would otherwise be reset by the pager's select
			var _defaultSize = parseInt(self.DefaultPageSize()) || 30;
			if (self.pager.pageSizeOptions.indexOf(_defaultSize) < 0) {
				self.pager.pageSizeOptions(_.sortBy(self.pager.pageSizeOptions().concat([_defaultSize])));
			}
			self.pager.pageSize(_defaultSize);
		}
		var queryRun = ++self._queryRun;
		return ajaxcall({
			url: options.execReportUrl,
			type: "POST",
			data: JSON.stringify({
				reportSql: reportSql,
				connectKey: connectKey,
				reportType: self.ReportType(),
				pageNumber: self.pager.currentPage(),
				pageSize: isPageSizeClick ? self.pager.pageSize() : (parseInt(self.DefaultPageSize()) || 30),
				sortBy: self.pager.sortColumn() || '',
				desc: self.pager.sortDescending() || false,
				reportSeries: reportSeries || "",
				pivotColumn: pivotData.pivotColumn,
				pivotFunction: pivotData.pivotFunction,
				reportData: pivotData.pivotColumn ? JSON.stringify(reportData) : '',
				SubTotalMode: self.hasPivotColumn() ? self.IncludeSubTotal() :false,
				includeColumnTotal: self.IncludeColumnTotal(),
				useAltPivot: self.appSettings.useAltPivot,
				adminMode: self.adminMode(),
			}),
			noBlocking: self.ReportMode() == 'dashboard' || self.activeDesign() || self.ReportMode() == 'subreport'
		}).done(function (result) {
			self.activeDesignRunning = false;
			if (queryRun !== self._queryRun) return;
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			self._suppressReportChanged = true;
			self.processReportResult(result, reportSql, connectKey, reportSeries, previewOnly);
			// Keep suppressed briefly while DOM settles after render
			setTimeout(function () { self._suppressReportChanged = false; }, 300);
		}).fail(function () {
			if (self.ReportMode() != 'subreport') return;
			self.ReportResult().Exception('The report could not be run.');
			self.ReportResult().HasError(true);
		});
	};

	self.countForExport = function (reportSql, connectKey) {
		var limit = parseInt(self.appSettings && self.appSettings.exportRowLimit) || 0;
		if (limit <= 0 || !reportSql || !connectKey) return $.Deferred().resolve().promise();
		var pivotData = self.preparePivotData();
		return ajaxcall({
			url: options.execReportUrl,
			type: "POST",
			data: JSON.stringify({
				reportSql: reportSql,
				connectKey: connectKey,
				reportType: self.ReportType(),
				pageNumber: 1,
				pageSize: 1,
				sortBy: '',
				desc: false,
				reportSeries: '',
				pivotColumn: pivotData.pivotColumn,
				pivotFunction: pivotData.pivotFunction,
				reportData: pivotData.pivotColumn ? JSON.stringify(self.BuildReportData()) : '',
				SubTotalMode: false,
				includeColumnTotal: false,
				useAltPivot: self.appSettings.useAltPivot,
				adminMode: self.adminMode()
			})
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			if (result && result.Pager) self.pager.totalRecords(result.Pager.TotalRecords || 0);
		});
	};

	self.expandSqls = ko.observableArray([]);
	self.ExpandAll = function () {
		self.expandSqls([]);
		var i = 0;
		var promises = [];
		_.forEach(self.ReportResult().ReportData().Rows, function (e) {
			promises.push(e.expand(i++));
		});
		self.allExpanded(true);

		return promises;
	};

	self.CollapseAll = function () {
		_.forEach(self.ReportResult().ReportData().Rows, function (e) {
			e.collapse();
		});
		self.allExpanded(false);
		self.expandSqls([]);
	};

	self.getExpandSqls = ko.computed(function () {
		if (!self.allExpanded() || self.expandSqls().length == 0) return [];
		return _.map(_.orderBy(self.expandSqls(), 'index'), function (x) { return x.sql; });
	});

	self.getColumnDetails = ko.pureComputed(function () {
		var cleaned = ko.toJS(self.columnDetails());

		cleaned.forEach(col => {
			if (col.currencyFormat !== undefined) col.currencySymbol = col.currencyFormat || null;
			if (col.decimalPlaces !== undefined) col.decimalPlacesDigit = col.decimalPlaces;
			if (col.fieldFormat !== undefined) col.fieldFormating = col.fieldFormat || null;
			if (col.fieldCondtionalFormats) {
				col.fieldCondtionalFormats.forEach(fmt => {
					if (fmt.filter && fmt.filter.Filters) {
						fmt.filter.Filters.forEach(flt => {
							if (flt.Field) {
								flt.Field = {
									fieldId: flt.Field.fieldId,
									fieldName: flt.Field.fieldName
								};
							}
						});
					}
				});
			}

			delete col.customSqlField;
			delete col.fieldSettings;
			delete col.functionConfig;

			if (col.linkFieldItem) {
				var lfi = col.linkFieldItem;
				col.linkFieldItem = {
					LinksToReport: lfi.LinksToReport,
					LinkedToReportId: lfi.LinkedToReportId,
					LinkedReportName: lfi.LinkedReportName,
					LinkedReportFolderName: lfi.LinkedReportFolderName,
					SendAsFilterParameter: lfi.SendAsFilterParameter,
					SelectedFilterId: lfi.SelectedFilterId,
					SelectedFilterTableName: lfi.SelectedFilterTableName,
					SelectedFilterFieldName: lfi.SelectedFilterFieldName,
					LinkToUrl: lfi.LinkToUrl,
					SendAsQueryParameter: lfi.SendAsQueryParameter,
					QueryParameterName: lfi.QueryParameterName
				};
			}
		});

		return JSON.stringify(cleaned);
	});

	self.zoomLevel = ko.observable(.9); 
	self.adjustedZoom = ko.computed(function () {
		return Math.round((self.zoomLevel() / 0.9) * 100);
	});

	self.zoomIn = function () {
		if (self.zoomLevel() < 2) { 
			self.zoomLevel(self.zoomLevel() + 0.1);
			updateZoom();
		}
	};

	self.zoomOut = function () {
		if (self.zoomLevel() > 0.5) { 
			self.zoomLevel(self.zoomLevel() - 0.1);
			updateZoom();
		}
	};

	self.resetZoom = function () {
		self.zoomLevel(1);
		updateZoom();
	};

	function updateZoom() {
		if (document.querySelector('.report-inner')) { 
			document.querySelector('.report-inner').style.transform = `scale(${self.zoomLevel()})`;
			document.querySelector('.report-inner').style.transformOrigin = "top center";
		}
		document.documentElement.style.setProperty('--dr-report-zoom', self.zoomLevel());
	}

	if (self.ReportMode() != 'subreport') {
		updateZoom();
	}

	self.heatMapOptions = {
		showMarker: ko.observable(false),
		gradient1: ko.observable('#0000ff'), // blue
		gradient2: ko.observable('#00ff00'), // lime
		gradient3: ko.observable('#ff0000'), // red
		showZipLayer: ko.observable(false),
		showCountyLayer: ko.observable(false),
		baseLayer: ko.observable('')
	}

	function drawHeatMap(chartDiv, heatPoints, markers) {
		const opts = self.heatMapOptions;
		const map = L.map(chartDiv);
		chartDiv._leaflet_map = map;

		if (heatPoints && heatPoints.length > 0) {
			const latLngs = heatPoints.map(p => L.latLng(p[0], p[1]));
			const bounds = L.latLngBounds(latLngs);
			map.fitBounds(bounds, { padding: [20, 20], maxZoom: 12 }); // one town shouldn't open at street level
		} 

		const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
			attribution: '&copy; OpenStreetMap contributors'
		});
		const grayLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
			attribution: 'Tiles &copy; Esri', maxNativeZoom: 16
		});
		const satelliteLayer = L.tileLayer(
			'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
			{ attribution: 'Tiles © Esri' }
		);

		if (opts.baseLayer() === 'gray') grayLayer.addTo(map);
		else if (opts.baseLayer() === 'satellite') satelliteLayer.addTo(map);
		else streetLayer.addTo(map);

		const gradient = {
			0.0: opts.gradient1(),  
			0.5: opts.gradient2(), 
			1.0: opts.gradient3()  
		};

		const maxPlotValue = Math.max(...heatPoints.map(p => p[2]));

		// Square root scale, so a few very large values don't wash out everything else
		const weighted = heatPoints.map(p => [p[0], p[1], Math.sqrt(Math.abs(p[2]) / (maxPlotValue || 1))]);
		// Point size follows how wide the data appears, so tile and expanded views match
		const heatBounds = L.latLngBounds(heatPoints.map(p => L.latLng(p[0], p[1])));
		const heatRadius = () => {
			const span = map.latLngToContainerPoint(heatBounds.getNorthEast()).x - map.latLngToContainerPoint(heatBounds.getSouthWest()).x;
			return Math.max(18, Math.min(45, span / 23));
		};

		// maxZoom 0 stops leaflet.heat fading values by zoom level
		const heat = L.heatLayer(weighted, {
			radius: heatRadius(),
			blur: heatRadius(),
			minOpacity: 0.3,
			max: 1,
			maxZoom: 0,
			gradient: gradient
		}).addTo(map);

		// Keep each point the same size on the ground as the map zooms
		map.on('zoomend', () => heat.setOptions({ radius: heatRadius(), blur: heatRadius() }));

		if (opts.showMarker() && markers) {			
			markers.addTo(map);
		}

		const hoverTooltip = L.tooltip({
			permanent: false,
			direction: "top",
			opacity: 0.9,
			className: "heatmap-tooltip"
		});

		let tooltipVisible = false;

		map.on("mousemove", function (e) {
			let closestPoint = null;
			let minDist = Infinity;

			for (const p of heatPoints) {
				if (!p || p.length < 3) continue;
				const lat = parseFloat(p[0]);
				const lon = parseFloat(p[1]);
				if (isNaN(lat) || isNaN(lon)) continue;

				const latlng = L.latLng(lat, lon);
				const dist = map.distance(e.latlng, latlng);
				if (dist < minDist && dist < 1000) {
					minDist = dist;
					closestPoint = p;
				}
			}

			if (closestPoint) {
				const lat = parseFloat(closestPoint[0]);
				const lon = parseFloat(closestPoint[1]);
				if (isFinite(lat) && isFinite(lon)) {
					const originalValue = closestPoint[2];

					hoverTooltip
						.setLatLng([lat, lon])
						.setContent(
							`<b>Value:</b> ${self.formatNumberShort(originalValue)}`
						);

					if (!tooltipVisible) {
						hoverTooltip.addTo(map);
						tooltipVisible = true;
					}
				}
			} else if (tooltipVisible) {
				map.removeLayer(hoverTooltip);
				tooltipVisible = false;
			}
		});

		map.on("zoomstart", () => {
			if (tooltipVisible) {
				map.removeLayer(hoverTooltip);
				tooltipVisible = false;
			}
		});

		const countyLayer = L.tileLayer.wms(
			'https://tigerweb.geo.census.gov/arcgis/services/TIGERweb/tigerWMS_Current/MapServer/WMSServer',
			{
				layers: '55,54',
				format: 'image/png',
				transparent: true,
				version: '1.3.0',
				crs: L.CRS.EPSG4326,
				opacity: 0.7
			}
		)

		const zipLayer = L.tileLayer.wms(
			'https://tigerweb.geo.census.gov/arcgis/services/TIGERweb/tigerWMS_Current/MapServer/WMSServer',
			{
				layers: '77,76',  
				format: 'image/png',
				transparent: true,
				version: '1.3.0',
				crs: L.CRS.EPSG4326,
				opacity: 0.7
			}
		);

		const baseMaps = {
			"Street View": streetLayer,
			"Grayscale": grayLayer,
			"Satellite": satelliteLayer
		};

		const overlayMaps = {
			"County Boundaries": countyLayer,
			"Zipcode Boundaries": zipLayer
		};

		const control = L.control.layers(baseMaps, overlayMaps, {
			collapsed: true,
			position: 'topright'
		}).addTo(map);

		map.on('baselayerchange', function (e) {
			if (e.name === 'Grayscale') opts.baseLayer('gray');
			else if (e.name === 'Satellite') opts.baseLayer('satellite');
			else opts.baseLayer('street');
		});

		map.on('overlayadd', function (e) {
			if (e.name === 'County Boundaries') opts.showCountyLayer(true);
			if (e.name === 'Zipcode Boundaries') opts.showZipLayer(true);
		});

		map.on('overlayremove', function (e) {
			if (e.name === 'County Boundaries') opts.showCountyLayer(false);
			if (e.name === 'Zipcode Boundaries') opts.showZipLayer(false);
		});

		if (opts.showCountyLayer()) countyLayer.addTo(map);
		if (opts.showZipLayer()) zipLayer.addTo(map);


		// Calculate intensity range
		const intensities = heatPoints.map(p => p[2]);
		const minValue = Math.min(...intensities);
		const maxValue = Math.max(...intensities);
		const midValue = maxValue * 0.25; // halfway along the square root scale
		const legend = L.control({ position: 'bottomleft' });

		legend.onAdd = function (map) {
			const div = L.DomUtil.create('div', 'heatmap-legend');

			const grades = [
				{ label: self.formatNumberShort(minValue), color: opts.gradient1() },
				{ label: self.formatNumberShort(midValue), color: opts.gradient2() },
				{ label: self.formatNumberShort(maxValue), color: opts.gradient3() }
			];

			let html = `
					<div style="
						padding:8px 12px; 
						background: rgba(255,255,255,0.9);
						border-radius:8px; 
						box-shadow:0 0 6px rgba(0,0,0,0.2);
						font-size:13px;
					">
						<strong>Intensity Scale</strong>
						<div style="display:flex; justify-content:space-between; align-items:flex-end; margin-top:6px;">
				`;

			grades.forEach(g => {
				html += `
						<div style="text-align:center;">
							<div style="width:40px; height:10px; background:${g.color}; margin-bottom:3px;"></div>
							<span>${g.label}</span>
						</div>
					`;
						});

						html += `
						</div>
					</div>
				`;

			div.innerHTML = html;
			return div;
		};

		legend.addTo(map);
	}
	self.showKpiSettings = ko.observable(false);
	self.kpiSettings = ko.observable({
		fontSize: ko.observable(48),
		alignment: ko.observable("center"),
		verticalAlignment: ko.observable("top"),
		fontColor: ko.observable("#000000"),
		backColor: ko.observable("#fffff"),
		positiveColor: ko.observable("#28a745"),
		negativeColor: ko.observable("#dc3545"),
		numberFormat: ko.observable("number"),   // number | money
		shortFormat: ko.observable("none"),      // none | thousand | million
		currencySymbol: ko.observable("$"),
		customFormat: ko.observable(null)
	});
	window.copiedKpiFormatGlobal = ko.observable(null);
	function applyCustomFormat(value, pattern) {
		let decimals = 0;
		if (pattern.indexOf(".") >= 0) {
			decimals = pattern.split(".")[1].length;
		}
		let fixed = Number(value).toFixed(decimals);
		let parts = fixed.split(".");
		parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
		return parts.join(".");
	}

	self.toggleKpiSettings = function () {
		self.showKpiSettings(!self.showKpiSettings());
	};
	self.updateKpi = function (clear) {
		if (clear != true) {
			var result = self.ReportResult().ReportData();
			if (result && result.FontSize) {
				result.FontSize(self.kpiSettings().fontSize() + "px");
				result.Alignment(self.kpiSettings().alignment());
				if (result.VerticalAlignment) result.VerticalAlignment(self.kpiSettings().verticalAlignment());
				result.FontColor(self.kpiSettings().fontColor());
				result.BackColor(self.kpiSettings().backColor());
				result.PositiveColor(self.kpiSettings().positiveColor());
				result.NegativeColor(self.kpiSettings().negativeColor());
				result.NumberFormat(self.kpiSettings().numberFormat());
				result.ShortFormat(self.kpiSettings().shortFormat());
				result.CurrencySymbol(self.kpiSettings().currencySymbol());
			}
		}
	};
	self.copyKpiFormat = function () {
		window.copiedKpiFormatGlobal({
			fontSize: self.kpiSettings().fontSize(),
			alignment: self.kpiSettings().alignment(),
			verticalAlignment: self.kpiSettings().verticalAlignment(),
			fontColor: self.kpiSettings().fontColor(),
			backColor: self.kpiSettings().backColor(),
			positiveColor: self.kpiSettings().positiveColor(),
			negativeColor: self.kpiSettings().negativeColor(),
			numberFormat: self.kpiSettings().numberFormat(),
			shortFormat: self.kpiSettings().shortFormat(),
			currencySymbol: self.kpiSettings().currencySymbol(),
			customFormat: self.kpiSettings().customFormat()
		});
		toastr.success("KPI format copied!");
	};
	self.pasteKpiFormat = function () {
		var format = window.copiedKpiFormatGlobal();
		if (format) {
			self.kpiSettings().fontSize(format.fontSize);
			self.kpiSettings().alignment(format.alignment);
			self.kpiSettings().verticalAlignment(format.verticalAlignment || "top");
			self.kpiSettings().fontColor(format.fontColor);
			self.kpiSettings().backColor(format.backColor);
			self.kpiSettings().positiveColor(format.positiveColor);
			self.kpiSettings().negativeColor(format.negativeColor);
			self.kpiSettings().numberFormat(format.numberFormat);
			self.kpiSettings().shortFormat(format.shortFormat);
			self.kpiSettings().currencySymbol(format.currencySymbol);
			self.kpiSettings().customFormat(format.customFormat);
			self.updateKpi();
			toastr.success("KPI format pasted!");
		} else {
			toastr.error("No KPI format copied yet.");
		}
	};
	self.kpiSettings().fontSize.subscribe(function (newVal) {
		self.updateKpi();
	});
	self.kpiSettings().alignment.subscribe(function (newVal) {
		self.updateKpi();
	});
	self.kpiSettings().verticalAlignment.subscribe(function (newVal) {
		self.updateKpi();
	});
	self.clearKpiSettings = function (clear) {
		self.kpiSettings().fontSize(48);
		self.kpiSettings().alignment("center");
		self.kpiSettings().verticalAlignment("top");
		self.kpiSettings().fontColor("#000000");//black
		self.kpiSettings().backColor("#fff");//white
		self.kpiSettings().positiveColor("#28a745");//green
		self.kpiSettings().negativeColor("#dc3545");//red
		self.kpiSettings().numberFormat("number");
		self.kpiSettings().shortFormat("none");
		self.kpiSettings().currencySymbol("$");
		self.kpiSettings().customFormat(null);
		self.updateKpi(clear);
	};
	self.chartOptions = ko.observable({
		title: self.ReportName(),
		animation: {
			startup: false,
			duration: 0,
			easing: 'out'
		},
		seriesColors: [],
		backgroundColor: '#fff',
		fontSize: 12,
		fontFamily: "",
		fontColor: "#000000",
		showXAxisLabel: true,
		showYAxisLabel: true,
		showSmallValuesOnLabel: false,
		fillEmptyDates: false,
		showMapScale: false,
		annotations : {
			alwaysOutside: true,
			textStyle: {
				fontSize: 12,
				auraColor: 'none',
				color: '#555'
			},
			boxStyle: {
				stroke: '#ccc',
				strokeWidth: 1,
				gradient: {
					color1: '#f3e5f5',
					color2: '#f3e5f5',
					x1: '0%', y1: '0%',
					x2: '100%', y2: '100%'
				}
			}
		},
		showLegend: true,
		legendPosition: "right",
		showGridlines: true,
		yAxisFormat: "",
		yMin: null,
		yMax: null
	});
	self.tableSettings = ko.observable({
		headerBackColor: null,
		headerFontColor: null,
		rowBackColor: null,
		rowFontColor: null,
		altRowBackColor: null,
		altRowFontColor: null,
		border: null,
		borderColor: null,
		backColor: null
	});
	self.showSettings = ko.observable(false);
	self.showTableSettings = ko.observable(false);
	self.flyFilterPanelOpen = ko.observable(false);
	self.clearTableSettings = function (data, event) {
		self.tableSettings().headerBackColor=null;
		self.tableSettings().headerFontColor=null;
		self.tableSettings().rowBackColor=null;
		self.tableSettings().rowFontColor=null;
		self.tableSettings().altRowBackColor=null;
		self.tableSettings().altRowFontColor=null;
		self.tableSettings().border = null;
		self.tableSettings().borderColor = null;
		self.tableSettings().backColor = null;
		self.ReportResult()?.ReportData()?.BackColor(null);
		self.tableSettings().headerAlign = null;
		self.tableSettings().headerBorder = null;
		self.tableSettings().headerBorderColor = null;
		self.tableSettings().headerBold = null;
		self.tableSettings().rowAlign = null;
		self.tableSettings().rowBorder = null;
		self.tableSettings().rowBorderColor = null;
		self.loadHeaderStyle();
		if (event) self.markFormatDirty();
		let inputs = document.querySelectorAll('#tbl-color-picker-' + self.ReportID());
		inputs.forEach(function (inp) {
			inp.value = null;   
		});
		self.updateTable(true);
	};
	self.copyTableFormat = function () {
		window.copiedTableFormat = { ...ko.toJS(self.tableSettings()) };
		toastr.success("Table format copied!");
	};
	self.pasteTableFormat = function () {
		if (window.copiedTableFormat) {
			self.tableSettings(window.copiedTableFormat);
			self.updateTable(true);
			self.loadHeaderStyle();
			self.markFormatDirty();
			toastr.success("Table format pasted!");
		} else {
			toastr.error("No table format copied yet.");
		}
	};
	self.toggleChartSettings = function () {
		self.showSettings(!self.showSettings());
	}; 
	self.toggleTableSettings = function () {
		self.showTableSettings(!self.showTableSettings());
	};
	self.updateTable = function (clear) {
		let setting = self.tableSettings();
		if (arguments[1] && arguments[1].type) self.markFormatDirty();

		_.forEach(self.SelectedFields(), function (f) {
			if (clear === true) f.headerBackColor(null);
			if (clear === true) f.headerFontColor(null);
			if (clear === true) f.backColor(null);
			if (clear === true) f.fontColor(null);
		});

		if (setting.backColor) {
			var result = self.ReportResult().ReportData();
			result.BackColor(setting.backColor);
		}
	};

	self.addSeriesColor = function () {
		var colors = self.chartOptions().seriesColors;
		var randomColor = "#" + Math.floor(Math.random() * 16777215).toString(16); // Generate random color
		colors.push(randomColor);
		self.chartOptions(Object.assign({}, self.chartOptions(), { seriesColors: colors }));
		self.updateChart();
	};
	self.updateSeriesColor = function (index, newColor) {
		var newColors = [...self.chartOptions().seriesColors]; // Clone array
		newColors[index] = newColor; // Update specific index
		self.chartOptions(Object.assign({}, self.chartOptions(), { seriesColors: newColors }));
		self.updateChart();
	};

	self.removeSeriesColor = function (color) {
		var colors = self.chartOptions().seriesColors.filter(c => c !== color);
		self.chartOptions(Object.assign({}, self.chartOptions(), { seriesColors: colors }));
		self.updateChart();
	};

	self.dateLocaleFor = function (name) {
		switch (name) {
			case 'United Kingdom': return 'en-GB';
			case 'New Zealand': return 'en-NZ';
			case 'France': return 'fr-FR';
			case 'German': return 'de-DE';
			case 'Spanish': return 'es-ES';
			case 'Chinese': return 'zh-CN';
			default: return 'en-US';
		}
	};

	// Format a date the way a result cell of this column is formatted (same rules as processReportResult)
	self.formatDateLikeColumn = function (date, col) {
		var ff = col.fieldFormat ? col.fieldFormat() : null;
		var explicitDateFormat = self.dateFormatTypes.indexOf(ff) >= 0;
		var globalDefaultName = (self.appSettings && self.appSettings.defaultDateFormat) || 'United States';
		if (explicitDateFormat && col.dateFormat() === 'Custom' && col.customDateFormat()) return self.formatDate(date, col.customDateFormat());
		var loc = self.dateLocaleFor(explicitDateFormat ? (col.dateFormat() || globalDefaultName) : globalDefaultName);
		var fmt = explicitDateFormat ? ff : (col.fieldType === 'Time' ? 'Time' : 'Date');
		if (fmt === 'Time') return date.toLocaleTimeString(loc, { hour: 'numeric', minute: 'numeric', second: 'numeric' });
		if (fmt === 'Date and Time') return date.toLocaleDateString(loc, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
		return date.toLocaleDateString(loc, { year: 'numeric', month: 'numeric', day: 'numeric' });
	};

	self.fillChartDateGaps = function (data, reportData) {
		var col = reportData.Columns[0];
		if (!col || data.rows.length < 2) return null;
		var agg = (self.SelectedFields()[0] && self.SelectedFields()[0].selectedAggregate()) || '';
		var months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
		var rawByLabel = {};
		_.forEach(reportData.Rows, function (row, i) { rawByLabel[row.Items[0].FormattedValue || ''] = { value: row.Items[0].Value, index: i }; });
		function raw(label) { return rawByLabel[label] ? rawByLabel[label].value : label; }

		var mode;
		if (agg === 'Group by Year') {
			mode = { key: function (v) { var y = parseInt(v, 10); return isNaN(y) ? null : y; }, next: function (k) { return k + 1; }, label: function (k) { return String(k); } };
		} else if (agg === 'Group by Month') {
			mode = {
				key: function (v) { var i = _.findIndex(months, function (m) { return m.toLowerCase() === String(v).trim().toLowerCase(); }); return i < 0 ? null : i; },
				next: function (k) { return k + 1; }, label: function (k) { return months[k]; }
			};
		} else if (agg === 'Group by Month/Year') {
			var numeric = /^\d{1,2}\/\d{4}$/.test(String(raw(data.rows[0][0])).trim());   // 08/2026 (MySQL, Postgres) or Aug 2026 (SQL Server)
			mode = {
				key: function (v) {
					var t = String(v).trim(), m = t.match(/^(\d{1,2})\/(\d{4})$/) || t.match(/^([A-Za-z]{3})[a-z]* (\d{4})$/);
					if (!m) return null;
					var month = /^\d/.test(m[1]) ? parseInt(m[1], 10) - 1 : _.findIndex(months, function (x) { return x.substr(0, 3).toLowerCase() === m[1].toLowerCase(); });
					return month < 0 ? null : parseInt(m[2], 10) * 12 + month;
				},
				next: function (k) { return k + 1; },
				label: function (k) { var y = Math.floor(k / 12), m = k % 12; return numeric ? ((m < 9 ? '0' : '') + (m + 1) + '/' + y) : months[m].substr(0, 3) + ' ' + y; }
			};
		} else {
			// plain dates and Group by Day: detect the spacing from the values
			var dates = _.map(data.rows, function (r) { return self.safeParseDate(raw(r[0])); });
			if (col.IsNumeric || _.some(dates, function (d) { return !d; })) return null;
			if (_.some(dates, function (d) { return d.getMinutes() || d.getSeconds(); })) return null;   // minute-level data, leave it
			var sorted = _.sortBy(dates, function (d) { return d.getTime(); });
			var unit = 'day';
			if (_.some(dates, function (d) { return d.getHours(); })) unit = 'hour';
			else if (_.every(dates, function (d) { return d.getDate() === 1; })) unit = _.every(dates, function (d) { return d.getMonth() === 0; }) ? 'year' : 'month';
			else if (_.every(sorted, function (d, i) { return i === 0 || Math.round((d - sorted[i - 1]) / 86400000) % 7 === 0; })) unit = 'week';
			mode = {
				key: function (v) { var d = self.safeParseDate(v); return d ? d.getTime() : null; },
				next: function (k) {
					var n = new Date(k);
					if (unit === 'hour') n.setHours(n.getHours() + 1);
					else if (unit === 'day') n.setDate(n.getDate() + 1);
					else if (unit === 'week') n.setDate(n.getDate() + 7);
					else if (unit === 'month') n.setMonth(n.getMonth() + 1);
					else n.setFullYear(n.getFullYear() + 1);
					return n.getTime();
				},
				label: function (k) {
					var text = self.formatDateLikeColumn(new Date(k), col);
					return unit === 'hour' && text.indexOf(':') < 0 ? new Date(k).toLocaleString() : text;
				}
			};
		}

		var byKey = {}, keys = [];
		for (var i = 0; i < data.rows.length; i++) {
			var k = mode.key(raw(data.rows[i][0]));
			if (k === null) return null;                        // not a date axis after all
			byKey[k] = { row: data.rows[i], index: rawByLabel[data.rows[i][0]] ? rawByLabel[data.rows[i][0]].index : i };
			keys.push(k);
		}
		var template = data.rows[0];
		var rows = [], map = [];
		for (var key = _.min(keys), last = _.max(keys); key <= last; key = mode.next(key)) {
			if (rows.length > 2000) return null;                // too many points to be useful
			if (byKey[key]) { rows.push(byKey[key].row); map.push(byKey[key].index); continue; }
			rows.push(_.map(template, function (v, j) { return j === 0 ? mode.label(key) : (typeof v === 'number' ? 0 : ''); }));
			map.push(-1);
		}
		data.rows = rows;
		return map;
	};

	self.updateChart = function () {
		self.DrawChart();
	};
	// formats only the chart's value axis, not the field itself; next tick so the dropdown's new value is read
	self.updateYAxisFormat = function () {
		setTimeout(self.DrawChart, 0);
	};
	self.updateLegend = function (selectedValue) {
		self.chartOptions().legendPosition = selectedValue;
		self.DrawChart();
	};
	self.skipDraw = options.skipDraw === true ? true : false;
	self.DrawChart = function () {
		if (!self.isChart() || (self.skipDraw === true && !self.activeDesign())) return;
		// Create the data table.
		var reportData = self.ReportResult().ReportData();
		if (!reportData) return;
		var chartDivId = 'chart_div_' + self.ReportID();
		var chartDiv = null;
		if (self.activeDesign()) {
			// In live preview mode, find the chart div inside the modal to avoid duplicate ID conflicts
			var modal = document.querySelector('.modal.show .live-preview-area, .modal.show .report-expanded-scroll');
			if (modal) {
				chartDiv = modal.querySelector('[id="' + chartDivId + '"]');
			}
		}
		if (!chartDiv && options.chartContainer) {
			var scope = document.querySelector(options.chartContainer);
			chartDiv = scope ? scope.querySelector('[id="' + chartDivId + '"]') : null;
			if (!chartDiv) return;
		}
		if (!chartDiv) {
			var ownDivs = _.filter(document.querySelectorAll('[data-chart-uid="' + self._chartUid + '"]'), function (el) { return !el.closest('[data-chart-scope]'); });
			chartDiv = _.find(ownDivs, function (el) { return !el.closest('.live-preview-area'); }) || ownDivs[0] || null;
		}
		if (!chartDiv) {
			var chartDivs = _.filter(document.querySelectorAll('[id="' + chartDivId + '"]'), function (el) { return !el.closest('[data-chart-scope]'); });
			// the closed designer's live preview holds a copy of the chart area; draw into the one on the page
			chartDiv = _.find(chartDivs, function (el) { return !el.closest('.live-preview-area'); }) || chartDivs[0];
		}
		if (!chartDiv || !reportData) return;
		if (chartDiv._echart) {
			chartDiv._echart.dispose();
			chartDiv._echart = null;
		}

		// Ensure the container has dimensions before init (needed for live preview in modals)
		if (self.activeDesign() && $('#modal-reportbuilder:visible').length > 0){
			chartDiv.style.width = '100%';
			chartDiv.style.minHeight = '300px';
			if (!chartDiv.style.height || chartDiv.style.height === '0px') {
				chartDiv.style.height = '350px';
			}
		}

		var chart = echarts.init(chartDiv);
		chartDiv._echart = chart;

		// ── Shared resize helpers (used by Map, Treemap, and all other chart types) ──
		var chartWidth; var chartHeight;
		var edgeThreshold = 20;
		var isNearEdge = false;
		function handlePointerDown(event) {
			if (options.arrangeDashboard && options.arrangeDashboard() == false) return;
			if (!isNearEdge) return;
			event.preventDefault();
			document.addEventListener('pointermove', handlePointerMove);
			document.addEventListener('pointerup', handlePointerUp);
		}
		function handlePointerMove(event) {
			if (options.arrangeDashboard && options.arrangeDashboard() == false) return;
			event.preventDefault();
			chartWidth = event.clientX - chartDiv.getBoundingClientRect().left;
			chartHeight = event.clientY - chartDiv.getBoundingClientRect().top;
			chartWidth = Math.max(100, chartWidth);
			chartHeight = Math.max(100, chartHeight);
			var el = chartDiv;
			el.style.width = chartWidth + 'px';
			el.style.height = chartHeight + 'px';
			if (el._echart) el._echart.resize();
		}
		function handlePointerUp(event) {
			if (options.arrangeDashboard && options.arrangeDashboard() == false) return;
			event.preventDefault();
			document.removeEventListener('pointermove', handlePointerMove);
			document.removeEventListener('pointerup', handlePointerUp);
			saveDimensions();
		}
		function saveDimensions() {
			var storedDimensions = localStorage.getItem('chart_dimensions_' + self.ReportID()) || '{}';
			var dimensions = JSON.parse(storedDimensions);
			if (options.arrangeDashboard && !self.isExpanded()) {
				dimensions.width = chartWidth;
				dimensions.height = chartHeight;
			} else {
				dimensions.fullWidth = chartWidth;
				dimensions.fullHeight = chartHeight;
			}
			localStorage.setItem('chart_dimensions_' + self.ReportID(), JSON.stringify(dimensions));
		}
		function retrieveDimensions() {
			var storedDimensions = localStorage.getItem('chart_dimensions_' + self.ReportID());
			var chartElement = chartDiv;
			var containerWidth = chartElement.parentElement.clientWidth;
			var parentElementHeight = chartElement.parentElement.parentElement.parentElement.offsetHeight;
			if (storedDimensions) {
				var dimensions = JSON.parse(storedDimensions);
				var savedWidth = parseInt(dimensions.width || dimensions.fullWidth || 0);
				var appliedWidth = savedWidth > 0 ? Math.min(savedWidth, containerWidth) + 'px' : '100%';
				var appliedHeight;
				if (options.arrangeDashboard && !self.isExpanded()) {
					var savedHeight = parseInt(dimensions.height || 0);
					var maxHeight = parentElementHeight > 10 ? parentElementHeight - 10 : 0;
					if (savedHeight > 0 && maxHeight > 0) savedHeight = Math.min(savedHeight, maxHeight);
					appliedHeight = savedHeight > 0 ? savedHeight : '450px';
				} else {
					appliedWidth = dimensions.fullWidth ? (parseInt(dimensions.fullWidth) > 0 ? Math.min(parseInt(dimensions.fullWidth), containerWidth) + 'px' : '100%') : appliedWidth;
					appliedHeight = dimensions.fullHeight || '450px';
				}
				chartElement.style.width = appliedWidth;
				chartElement.style.height = typeof appliedHeight === 'number' ? appliedHeight + 'px' : appliedHeight;
			} else {
				chartElement.style.width = '100%';
				chartElement.style.maxWidth = '100%';
				var defaultHeight = '450px';
				if (options.reportMode == 'dashboard' && !self.ShowDataWithGraph() && parentElementHeight > 10) {
					defaultHeight = (parentElementHeight - 10) + 'px';
				}
				chartElement.style.height = defaultHeight;
			}
		}
		function setupResizeHandlers() {
			if (self.activeDesign() && $('#modal-reportbuilder:visible').length > 0) return;
			var parentDiv = chartDiv;
			var chartContainer = (parentDiv && parentDiv.children[0]) ? parentDiv.children[0].children[0] : null;
			if (chartContainer) {
				chartContainer.addEventListener('pointerdown', handlePointerDown);
				// Arrange mode is checked on each move: charts drawn before it was turned on (like maps) still resize
				chartContainer.addEventListener('pointermove', function (e) {
					if (options.arrangeDashboard && options.arrangeDashboard() == false) {
						isNearEdge = false;
						return;
					}
					var rect = chartContainer.getBoundingClientRect();
					var nearRight = (rect.right - e.clientX) <= edgeThreshold;
					var nearBottom = (rect.bottom - e.clientY) <= edgeThreshold;
					isNearEdge = nearRight || nearBottom;
					if (nearRight && nearBottom) {
						chartContainer.style.cursor = 'nwse-resize';
					} else if (nearRight) {
						chartContainer.style.cursor = 'ew-resize';
					} else if (nearBottom) {
						chartContainer.style.cursor = 'ns-resize';
					} else {
						chartContainer.style.cursor = 'default';
					}
					if (isNearEdge) {
						chartContainer.style.border = '1px dashed #aaa';
						chartContainer.style.boxSizing = 'content-box';
					} else {
						chartContainer.style.border = 'none';
						chartContainer.style.boxSizing = 'border-box';
					}
				});
				chartContainer.addEventListener('pointerleave', function () {
					chartContainer.style.cursor = 'default';
					chartContainer.style.border = 'none';
					chartContainer.style.boxSizing = 'border-box';
					isNearEdge = false;
				});
			}
		}

		if (self.ReportType() === "HeatMap") {
			if (chartDiv.offsetHeight === 0) {
				chartDiv.style.height = '400px';
			}
			if (self.isExpanded()) {
				if (chartDiv._collapsedHeight === undefined) chartDiv._collapsedHeight = chartDiv.style.height;
				chartDiv.style.width = '100%';
				chartDiv.style.height = Math.max(400, window.innerHeight - chartDiv.getBoundingClientRect().top - 40) + 'px';
			} else if (chartDiv._collapsedHeight !== undefined) {
				chartDiv.style.height = chartDiv._collapsedHeight;
				chartDiv._collapsedHeight = undefined;
			}
			if (chartDiv._leaflet_map) {
				chartDiv._leaflet_map.remove();
				chartDiv._leaflet_map = null;
			}
			chartDiv.innerHTML = "";
			if (!reportData.Columns || reportData.Columns.length < 2) {
				if (!self.activeDesign()) {
					toastr.error("HeatMap requires at least two numeric columns for Latitude and Longitude");
				}
				return;
			}

			var col0 = reportData.Columns[0];
			var col1 = reportData.Columns[1];
			if (!col0.IsNumeric || !col1.IsNumeric) {
				if (!self.activeDesign()) {
					toastr.error("HeatMap requires first two columns to be numeric (Latitude, Longitude)");
				}
				return;
			}

			var intensityCol = null;
			_.forEach(reportData.Columns, function (c, i) {
				if (i > 1 && c.IsNumeric && !c.groupInGraph() && !intensityCol) {
					intensityCol = { index: i, column: c };
				}
			});

			if (!intensityCol) {
				if (!self.activeDesign()) {
					toastr.error("HeatMap requires at least one numeric column after Lat/Long for intensity");
				}
				return;
			}

			var heatPoints = [];
			var markerLayer = L.layerGroup();

			_.forEach(reportData.Rows, function (row) {
				if (!row.Items || row.Items.length <= intensityCol.index) return;
				var lat = parseFloat(row.Items[0].Value);
				var lon = parseFloat(row.Items[1].Value);
				var intensity = parseFloat(row.Items[intensityCol.index].Value);
				if (isNaN(lat) || isNaN(lon) || isNaN(intensity)) return;

				heatPoints.push([lat, lon, intensity]);

				var labelParts = [];

				_.forEach(reportData.Columns, function (c, idx) {
					if (!c.groupInGraph() && row.Items[idx] && idx > 1) {
						labelParts.push((c.fieldLabel() || c.ColumnName) + ": " + row.Items[idx].FormattedValue);
					}
				});

				var tooltipText = labelParts.join("<br/>");

				

				if (self.heatMapOptions.showMarker()) {
					var marker = L.marker([lat, lon]).bindPopup(tooltipText);
					markerLayer.addLayer(marker);
				}
			});

			if (heatPoints.length === 0) {
				toastr.error("No valid incident data found for HeatMap");
				return;
			}

			drawHeatMap(chartDiv, heatPoints, markerLayer);

			return;
		}

		var data = {
			columns: [],
			rows: []
		};

		var pivotIdx = _.findIndex(self.SelectedFields(), function (f) { return f.selectedAggregate() == 'Pivot'; });
		if (pivotIdx >= 0 && self.appSettings.useAltPivot) {
			var valueFields = self.SelectedFields().slice(pivotIdx + 1);
			_.forEach(reportData.Columns, function (c, i) {
				if (i > 0 && _.some(valueFields, function (f) { return f.fieldName == c.ColumnName || ko.unwrap(f.fieldLabel) == c.ColumnName; })) {
					c.groupInGraph = ko.observable(true);
				}
			});
		}

		function chartColumnName(col) {
			var label = col.fieldLabel();
			return label ? col.ColumnName.slice(0, col.ColumnName.lastIndexOf('|') + 1) + label : col.ColumnName;
		}

		var subGroups = [];
		var valColumns = [];
		var series = {};
		var isLatLongMap = (self.ReportType() == "Map"
			&& reportData.Columns.length > 1
			&& reportData.Columns[0].IsNumeric
			&& reportData.Columns[1].IsNumeric);

		_.forEach(reportData.Columns, function (e, i) {
			var field = self.SelectedFields()[i];
			if (i == 0) {
				data.columns.push({
					type: isLatLongMap ? 'number' : 'category',
					name: e.fieldLabel() || e.ColumnName
				});
			} else if (e.IsNumeric && !e.groupInGraph()) {
				valColumns.push({ index: valColumns.length + 1, column: chartColumnName(e) }); // position in the chart row, which skips columns not plotted
				if (e.seriesType() != self.comboChartType()) series[valColumns.length - 1] = { type: e.seriesType() };
			} else if (!e.groupInGraph() && self.ReportType() == 'Treemap') {
				data.columns.push({
					type: e.IsNumeric ? 'number' : 'category',
					name: e.fieldLabel() || e.ColumnName
				});
			}
		});

		if (isLatLongMap && valColumns.length === 0 && reportData.Columns.length > 2) {
			var labelCol = reportData.Columns[2];
			if (labelCol) {
				data.columns.push({
					type: 'category',
					name: labelCol.fieldLabel() || labelCol.ColumnName
				});
			}
		}

		if (subGroups.length == 0) {
			_.forEach(reportData.Columns, function (e, i) {
				if (i > 0 && e.IsNumeric && !e.groupInGraph()) {
					data.columns.push({
						type: 'number',
						name: chartColumnName(e)
					});
				}
			});
		}

		var rowArray = [];
		var dataColumns = [];

		_.forEach(reportData.Rows, function (e) {
			var itemArray = [];

			_.forEach(e.Items, function (r, n) {
				var column = reportData.Columns[n];
				var isNumeric = r.Column.IsNumeric;
				var value = (function () {
					if (isNumeric && typeof r.FormattedValue === 'string' && r.FormattedValue.trim().endsWith('%')) {
						return parseFloat(r.FormattedValue.replace('%', '').trim());
					}
					return isNumeric ? parseFloat(r.Value) : r.FormattedValue || (isNumeric ? 0 : '');
				})();

				if (isLatLongMap && (n === 0 || n === 1)) {
					itemArray.push(value);
				} else if (n == 0) {
					if (subGroups.length > 0) {
						var match = _.find(rowArray, x => x[0] == r.Value);
						if (match) {
							rowArray = rowArray.filter(x => x[0] != r.Value);
							itemArray = match;
						} else {
							itemArray.push(value);
						}
					} else {
						itemArray.push(r.FormattedValue || '');
					}
				} else if (subGroups.length > 0) {
					var isSubGroup = _.some(subGroups, x => x.index == n);
					if (isSubGroup) {
						if (!_.includes(dataColumns, r.Value)) {
							dataColumns.push(r.Value || '');
							_.forEach(valColumns, function (j, idx) {
								data.columns.push({
									type: 'number',
									name: r.Value + (idx === 0 ? '' : '-' + idx)
								});
							});
						}
					} else if (isNumeric) {
						itemArray.push(value);
					}
				} else if ((isNumeric || self.ReportType() === 'Treemap') && !column.groupInGraph()) {
					itemArray.push(value);
				}
			});

			rowArray.push(itemArray);
		});

		_.forEach(rowArray, function (x) {
			if (x.length != data.columns.length) {
				for (var i = 0; i <= data.columns.length - x.length; i++) {
					x.push(0);
				}
			}
		});

		data.rows = rowArray;
		var chartRowMap = null;
		if (self.chartOptions().fillEmptyDates && ['Line', 'Bar', 'Combo'].indexOf(self.ReportType()) >= 0 && !isLatLongMap) {
			chartRowMap = self.fillChartDateGaps(data, reportData);
		}

		// Set chart options
		var chartOptions = self.chartOptions();

		var option = {
			title: chartOptions.title ? {
				text: chartOptions.title,
				textStyle: {
					fontSize: chartOptions.fontSize,
					fontFamily: chartOptions.fontFamily || undefined,
					color: chartOptions.fontColor
				}
			} : null,

			backgroundColor: chartOptions.backgroundColor,

			animation: chartOptions.animation && chartOptions.animation.startup === false ? false : true,
			animationDuration: chartOptions.animation?.duration || 0,
			animationEasing: chartOptions.animation?.easing || 'linear',

			tooltip: {
				trigger: 'axis',
				confine: true
			},

			legend: (function () {
				var pos = chartOptions.legendPosition;
				var isNone = pos === 'none' || chartOptions.showLegend !== true;
				var legendOpt = {
					show: !isNone,
					textStyle: {
						fontSize: chartOptions.fontSize,
						fontFamily: chartOptions.fontFamily || undefined,
						color: chartOptions.fontColor
					}
				};
				if (pos === 'right') {
					legendOpt.orient = 'vertical';
					legendOpt.right = 10;
					legendOpt.top = 'middle';
				} else if (pos === 'left') {
					legendOpt.orient = 'vertical';
					legendOpt.left = 10;
					legendOpt.top = 'middle';
				} else if (pos === 'bottom') {
					legendOpt.orient = 'horizontal';
					legendOpt.bottom = 0;
					legendOpt.left = 'center';
				} else {
					// default: top-center
					legendOpt.orient = 'horizontal';
					legendOpt.top = 0;
					legendOpt.left = 'center';
				}
				return legendOpt;
			})(),

			grid: {
				containLabel: true
			},

			xAxis: {
				type: 'category',
				axisLabel: {
					show: chartOptions.showXAxisLabel === true,
					fontSize: chartOptions.fontSize,
					fontFamily: chartOptions.fontFamily || undefined,
					color: chartOptions.fontColor
				},
				splitLine: {
					show: chartOptions.showGridlines === true
				}
			},

			yAxis: {
				type: 'value',
				axisLabel: {
					show: chartOptions.showYAxisLabel === true,
					fontSize: chartOptions.fontSize,
					fontFamily: chartOptions.fontFamily || undefined,
					color: chartOptions.fontColor
				},
				splitLine: {
					show: chartOptions.showGridlines === true
				},
				min: chartOptions.yMin !== null && chartOptions.yMin !== "" ? Number(chartOptions.yMin) : null,
				max: chartOptions.yMax !== null && chartOptions.yMax !== "" ? Number(chartOptions.yMax) : null
			},

			series: []
		};

		if (chartOptions.seriesColors && chartOptions.seriesColors.length > 0) {
			option.color = chartOptions.seriesColors;
		}

		var yAxisFormatter = null;

		// Y-Axis Format from the chart settings, or Auto: the first value column's own format
		var valueCol = null;
		for (var ci = 1; ci < reportData.Columns.length; ci++) {
			if (reportData.Columns[ci].IsNumeric && !reportData.Columns[ci].groupInGraph()) {
				valueCol = reportData.Columns[ci];
				break;
			}
		}
		if (valueCol || chartOptions.yAxisFormat) {
			var vFormat = chartOptions.yAxisFormat || (valueCol && valueCol.fieldFormat ? valueCol.fieldFormat() : null);
			var vDecimals = valueCol && valueCol.decimalPlaces ? valueCol.decimalPlaces() : null;
			var vCurrency = (valueCol && valueCol.currencyFormat ? valueCol.currencyFormat() : null) || (vFormat === 'Currency' ? '$' : null);
			var hasDecimals = vDecimals != null && vDecimals !== '';

			if (vFormat === 'Currency' && vCurrency) {
				yAxisFormatter = function (value) {
					var dp = hasDecimals ? Number(vDecimals) : 2;
					return vCurrency + Number(value).toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });
				};
			} else if (vFormat === 'Percentage') {
				yAxisFormatter = function (value) {
					if (hasDecimals) {
						value = Number(value).toFixed(Number(vDecimals));
					}
					return value + '%';
				};
			} else if (vFormat === 'Decimal' && (hasDecimals || chartOptions.yAxisFormat === 'Decimal')) {
				var dp = hasDecimals ? Number(vDecimals) : 2;
				yAxisFormatter = function (value) {
					return Number(value).toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });
				};
			} else if (vFormat === 'Number' && chartOptions.yAxisFormat === 'Number') {
				yAxisFormatter = function (value) {
					return Number(value).toLocaleString(undefined, { maximumFractionDigits: hasDecimals ? Number(vDecimals) : 0 });
				};
			}
		}

		if (self.colorScheme() != null && self.colorScheme().length > 0) {
			chartOptions.colors = self.colorScheme().slice(1);
			chartOptions.backgroundColor = self.colorScheme()[0], // Set the background color here
				chartOptions.chartArea = { backgroundColor: self.colorScheme()[0] }
		}

		if (options.chartSize) {
			chartOptions.width = options.chartSize.width;
			chartOptions.height = options.chartSize.height;
		}

		if (option.series.length === 0 && data.rows && data.rows.length > 0) {
			_.forEach(valColumns, function (c) {
				option.series.push({
					name: c.column,
					type: 'bar',
					data: data.rows.map(function (r) {
						return r[c.index];
					})
				});
			});
		}

		if (self.ReportType() == "Pie") {
			option.series = [{
				type: 'pie',
				radius: self.pieChartDonut() === true ? ['50%', '70%'] : '70%',
				data: data.rows.map(function (r) {
					return { name: r[0], value: r[1] };
				})
			}];
			option.xAxis = null;
			option.yAxis = null;
			option.grid = null;
			option.tooltip = { trigger: 'item' };
		}

		if (self.ReportType() == "Bar") {
			var isHorizontal = self.barChartHorizontal() === true;
			_.forEach(option.series, function (s) {
				s.type = 'bar';
				if (self.barChartStacked() === true) {
					s.stack = 'total';
				}
			});
			var categoryData = data.rows.map(function (r) { return r[0]; });
			if (isHorizontal) {
				// Horizontal bar: swap axes — yAxis is category, xAxis is value
				option.yAxis.type = 'category';
				option.yAxis.data = categoryData;
				option.xAxis.type = 'value';
				option.xAxis.data = null;
				// Swap min/max to xAxis for horizontal
				option.xAxis.min = option.yAxis.min; option.yAxis.min = null;
				option.xAxis.max = option.yAxis.max; option.yAxis.max = null;
			} else {
				option.xAxis.data = categoryData;
			}
		}

		if (self.ReportType() == "Line") {
			_.forEach(option.series, function (s) {
				s.type = 'line';
				if (self.lineChartArea() === true) {
					s.areaStyle = {};
				}
			});
			option.xAxis.data = data.rows.map(function (r) {
				return r[0];
			});

		}

		if (self.ReportType() == 'Combo') {
			// Normalize a series type value (string or legacy object) to an ECharts type + areaStyle flag
			function normalizeSeriesType(raw) {
				// Guard: if raw is an object (e.g. { value: 'bars', label: 'Bars' }), extract the value
				var t = (typeof raw === 'object' && raw !== null ? (raw.value || '') : (raw || '')).toLowerCase();
				if (t === 'bars' || t === 'bar') return { type: 'bar', area: false };
				if (t === 'area')                return { type: 'line', area: true };
				return                           { type: 'line', area: false }; // 'line' or unknown
			}
			var defaultNorm = normalizeSeriesType(self.comboChartType());
			_.forEach(option.series, function (s, idx) {
				var norm = series[idx] ? normalizeSeriesType(series[idx].type) : defaultNorm;
				s.type = norm.type;
				if (norm.area) {
					s.areaStyle = {};
				}
			});
			option.xAxis.data = data.rows.map(function (r) {
				return r[0];
			});
		}

		if (self.ReportType() == "Map") {
			var mapRegion = self.mapRegion() || 'World';
			var otherRegion = self.otherMapRegion() || '';

			// Pure GeoJSON sources — no external library needed
			var GEOJSON_URLS = {
				'world': 'https://cdn.jsdelivr.net/gh/apache/echarts-website@asf-site/examples/data/asset/geo/world.json',
				'USA': 'https://cdn.jsdelivr.net/gh/apache/echarts-website@asf-site/examples/data/asset/geo/USA.json'
			};

			// Resolve map config by region selection
			var mapName, geoCenter, geoZoom, geoJsonUrl;
			if (mapRegion == 'US States') {
				mapName = 'USA';
				geoCenter = [-98, 38];
				geoZoom = 1.2;
				geoJsonUrl = GEOJSON_URLS['USA'];
			} else if (mapRegion == 'North America') {
				mapName = 'world';
				geoCenter = [-100, 55];
				geoZoom = 2.5;
				geoJsonUrl = GEOJSON_URLS['world'];
			} else if (mapRegion == 'Other' && otherRegion) {
				mapName = 'other_' + otherRegion.toLowerCase().replace(/\s+/g, '_');
				geoCenter = null;
				geoZoom = 1;
				geoJsonUrl = null; // fetched via Nominatim
			} else {
				// World (default)
				mapName = 'world';
				geoCenter = null;
				geoZoom = 1.2;
				geoJsonUrl = GEOJSON_URLS['world'];
			}

			// low to high, blue through yellow to red
			var colors = self.colorScheme().length ? self.colorScheme() : ['#313695', '#4575b4', '#74add1', '#abd9e9', '#e0f3f8', '#ffffbf', '#fee090', '#fdae61', '#f46d43', '#d73027', '#a50026'];

			function renderEChartsMap(registeredMapName) {
				var mapOption;

				if (isLatLongMap) {
					// Scatter/marker mode using lat/long columns
					var scatterData = [];
					_.forEach(reportData.Rows, function (row) {
						if (!row.Items || row.Items.length < 2) return;
						var lat = parseFloat(row.Items[0].Value);
						var lon = parseFloat(row.Items[1].Value);
						if (isNaN(lat) || isNaN(lon)) return;
						var label = row.Items.length > 2 ? (row.Items[2].FormattedValue || row.Items[2].Value || '') : '';
						var val = row.Items.length > 3 ? parseFloat(row.Items[3].Value) : 1;
						scatterData.push({ name: label, value: [lon, lat, isNaN(val) ? 1 : val] });
					});

					var maxScatter = Math.max.apply(null, scatterData.map(function (d) { return Math.abs(d.value[2]); }).concat([1]));
					mapOption = {
						backgroundColor: chartOptions.backgroundColor || '#fff',
						title: chartOptions.title ? { text: chartOptions.title, textStyle: { fontSize: chartOptions.fontSize, color: chartOptions.fontColor } } : null,
						tooltip: { trigger: 'item', formatter: function (p) { return p.name + (p.value[2] !== undefined ? ': ' + p.value[2] : ''); } },
						geo: {
							map: registeredMapName,
							roam: true,
							center: geoCenter || undefined,
							zoom: geoZoom || 1,
							itemStyle: { areaColor: '#e7e8ea', borderColor: '#aaa' },
							emphasis: { itemStyle: { areaColor: '#a5dff9' } }
						},
						series: [{
							type: 'scatter',
							coordinateSystem: 'geo',
							data: scatterData,
							symbolSize: function (val) { return 5 + 21 * Math.sqrt(Math.abs(val[2]) / maxScatter); },
							itemStyle: { color: colors[3] || '#4575b4', opacity: 0.8 },
							emphasis: { itemStyle: { color: colors[4] || '#313695' } }
						}]
					};
				} else {
					// Choropleth mode — first column is region name, second is value
					var regionData = [];
					var minVal = Infinity, maxVal = -Infinity;
					// common country names in data -> names used by the world map
					var worldAliases = {
						'usa': 'United States', 'us': 'United States', 'u.s.': 'United States', 'u.s.a.': 'United States', 'united states of america': 'United States', 'america': 'United States',
						'uk': 'United Kingdom', 'u.k.': 'United Kingdom', 'great britain': 'United Kingdom', 'britain': 'United Kingdom', 'england': 'United Kingdom',
						'czech republic': 'Czech Rep.', 'czechia': 'Czech Rep.', 'south korea': 'Korea', 'republic of korea': 'Korea', 'north korea': 'Dem. Rep. Korea',
						'russian federation': 'Russia', 'viet nam': 'Vietnam', 'laos': 'Lao PDR', 'dominican republic': 'Dominican Rep.',
						'central african republic': 'Central African Rep.', 'democratic republic of the congo': 'Dem. Rep. Congo', 'dr congo': 'Dem. Rep. Congo',
						'republic of the congo': 'Congo', 'bosnia and herzegovina': 'Bosnia and Herz.', 'south sudan': 'S. Sudan', 'equatorial guinea': 'Eq. Guinea',
						'north macedonia': 'Macedonia', 'eswatini': 'Swaziland', 'solomon islands': 'Solomon Is.', 'falkland islands': 'Falkland Is.', 'western sahara': 'W. Sahara',
						'uae': 'United Arab Emirates', 'holland': 'Netherlands', 'the netherlands': 'Netherlands'
					};
					_.forEach(reportData.Rows, function (row) {
						if (!row.Items || row.Items.length < 2) return;
						var regionName = row.Items[0].FormattedValue || row.Items[0].Value || '';
						if (mapName === 'world') regionName = worldAliases[String(regionName).trim().toLowerCase()] || regionName;
						var val = parseFloat(row.Items[1].Value);
						if (isNaN(val)) val = 0;
						if (val < minVal) minVal = val;
						if (val > maxVal) maxVal = val;
						regionData.push({ name: regionName, value: val });
					});
					if (!isFinite(minVal)) minVal = 0;
					if (!isFinite(maxVal)) maxVal = 1;

					var seriesLabel = reportData.Columns.length > 1
						? (reportData.Columns[1].fieldLabel ? reportData.Columns[1].fieldLabel() : reportData.Columns[1].ColumnName)
						: '';

					mapOption = {
						backgroundColor: chartOptions.backgroundColor || '#fff',
						title: chartOptions.title ? { text: chartOptions.title, textStyle: { fontSize: chartOptions.fontSize, color: chartOptions.fontColor } } : null,
						tooltip: {
							trigger: 'item',
							formatter: function (p) {
								return p.name + ': ' + (p.value !== undefined && !isNaN(p.value) ? p.value : 'N/A');
							}
						},
						visualMap: {
							show: chartOptions.showMapScale === true,
							min: minVal,
							max: maxVal,
							text: ['High', 'Low'],
							right: 10,
							bottom: 10,
							itemWidth: 10,
							itemHeight: 110,
							textGap: 6,
							textStyle: { fontSize: 11, color: chartOptions.fontColor || '#555' },
							realtime: false,
							calculable: true,
							formatter: function (v) { return Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 }); },
							inRange: { color: colors.length >= 2 ? colors : ['#e0f3f8', '#313695'] }
						},
						series: [{
							name: seriesLabel,
							type: 'map',
							map: registeredMapName,
							roam: true,
							center: geoCenter || undefined,
							zoom: geoZoom || 1,
							data: regionData,
							itemStyle: { areaColor: '#eef0f3', borderColor: '#c3c8d0', borderWidth: 0.5 },
							emphasis: { label: { show: true }, itemStyle: { borderColor: '#555', borderWidth: 1 } },
							select: { disabled: true }
						}]
					};
				}

				// Apply saved dimensions
				if (self.ReportMode() != 'print') retrieveDimensions();

				if (self.activeDesign() && $('#modal-reportbuilder:visible').length > 0) {
					chartDiv.style.width = '100%';
					chartDiv.style.maxWidth = '100%';
					chartDiv.style.height = '350px';
					chartDiv.style.minHeight = '300px';
					chartDiv.style.overflow = 'hidden';
				}

				chart.setOption(mapOption);
				chart.resize();

				if (self.activeDesign()) {
					setTimeout(function () { chart.resize(); }, 300);
				}

				chart.off('finished');
				chart.on('finished', function () {
					var img = chart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: chartOptions.backgroundColor || '#fff' });
					self.ChartData(img);
					window.chartImageUrl = img;
				});

				// Map click → drilldown
				chart.off('click');
				chart.on('click', function (params) {
					if (params && params.dataIndex != null && reportData.Rows && reportData.Rows[params.dataIndex]) {
						self.ChartDrillDownData(null);
						reportData.Rows[params.dataIndex].expand();
						$("#drilldownModal").modal('show');
					}
				});

				// Enable edge-drag resize for map charts
				setupResizeHandlers();
			}

			// Fetch pure GeoJSON, register with ECharts, then render.
			// Caches via echarts.getMap() so subsequent renders skip the fetch.
			function fetchAndRenderMap(mName, url, nominatimQuery) {
				// Already registered — render immediately without re-fetching
				if (echarts.getMap(mName)) {
					renderEChartsMap(mName);
					return;
				}

				if (nominatimQuery) {
					// 'Other' region — query Nominatim for boundary polygon GeoJSON
					$.ajax({
						url: 'https://nominatim.openstreetmap.org/search?q=' + encodeURIComponent(nominatimQuery) + '&format=json&limit=1&polygon_geojson=1',
						type: 'GET',
						success: function (result) {
							if (result && result.length > 0 && result[0].geojson) {
								var geojson = result[0].geojson;
								var featureCollection = geojson.type === 'FeatureCollection' ? geojson : {
									type: 'FeatureCollection',
									features: [{ type: 'Feature', geometry: geojson, properties: { name: nominatimQuery } }]
								};
								echarts.registerMap(mName, { geoJSON: featureCollection });
								renderEChartsMap(mName);
							} else {
								toastr.error('Could not find map data for: ' + nominatimQuery);
							}
						},
						error: function () { toastr.error('Failed to load map data for: ' + nominatimQuery); }
					});
					return;
				}

				// Fetch pure GeoJSON and register directly — no conversion needed
				$.ajax({
					url: url,
					type: 'GET',
					dataType: 'json',
					success: function (geoJson) {
						echarts.registerMap(mName, { geoJSON: geoJson });
						renderEChartsMap(mName);
					},
					error: function () { toastr.error('Failed to load map data.'); }
				});
			}

			fetchAndRenderMap(mapName, geoJsonUrl, mapRegion == 'Other' ? otherRegion : null);
			return;
		}

		if (self.ReportType() == 'Treemap') {
			// Build ECharts treemap data from rows
			// Expected columns: Item (name), Parent (parent name), Value (size)
			var isInvalid = false;
			var colors = self.colorScheme().length ? self.colorScheme() : ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc949', '#af7aa1', '#ff9da7', '#9c755f', '#bab0ab'];

			// Build a lookup of parent→children
			var nodeMap = {}; // name → { name, value, children[] }
			var childNames = {};
			var parentNames = {};

			_.forEach(reportData.Rows, function (e) {
				var itemName = (e.Items[0].FormattedValue || e.Items[0].Value || '').toString();
				var parentName = e.Items[1].Value ? (e.Items[1].FormattedValue || e.Items[1].Value || '').toString() : null;
				var val = e.Items.length > 2 ? parseFloat(e.Items[2].Value) : 1;
				if (isNaN(val)) val = 0;

				if (!nodeMap[itemName]) {
					nodeMap[itemName] = { name: itemName, value: val, children: [] };
				} else {
					nodeMap[itemName].value = val;
				}

				if (parentName) {
					childNames[itemName] = parentName;
					if (!nodeMap[parentName]) {
						nodeMap[parentName] = { name: parentName, value: null, children: [] };
					}
					parentNames[parentName] = true;
				}
			});

			// Link children to parents
			_.forEach(childNames, function (parentName, childName) {
				if (nodeMap[parentName] && nodeMap[childName]) {
					nodeMap[parentName].children.push(nodeMap[childName]);
				}
			});

			// Find root nodes (nodes that are not children of anyone)
			var roots = [];
			_.forEach(nodeMap, function (node, name) {
				if (!childNames[name]) {
					roots.push(node);
				}
			});

			// If multiple roots, wrap in a single root
			var treemapData;
			if (roots.length === 1) {
				treemapData = roots[0].children.length > 0 ? roots[0].children : roots;
			} else if (roots.length > 1) {
				treemapData = roots;
			} else {
				toastr.error('No valid treemap data found.');
				return;
			}

			// For leaf nodes (no children), remove empty children array so treemap sizes by value
			function cleanLeaves(nodes) {
				_.forEach(nodes, function (n) {
					if (n.children && n.children.length === 0) {
						delete n.children;
					} else if (n.children) {
						cleanLeaves(n.children);
					}
				});
			}
			cleanLeaves(treemapData);

			option = {
				tooltip: {
					formatter: function (info) {
						var val = info.value;
						return info.name + ': ' + (val != null ? val : '');
					}
				},
				series: [{
					type: 'treemap',
					data: treemapData,
					leafDepth: 2,
					roam: false,
					breadcrumb: { show: true },
					label: {
						show: true,
						formatter: '{b}',
						fontSize: 12
					},
					upperLabel: {
						show: true,
						height: 20,
						color: '#fff',
						fontSize: 11
					},
					itemStyle: {
						borderColor: '#fff',
						borderWidth: 2,
						gapWidth: 1
					},
					levels: [
						{
							itemStyle: {
								borderColor: '#555',
								borderWidth: 3,
								gapWidth: 3
							},
							upperLabel: { show: true }
						},
						{
							colorSaturation: [0.35, 0.5],
							itemStyle: {
								borderColorSaturation: 0.6,
								gapWidth: 1
							}
						}
					],
					color: colors
				}]
			};

			// Remove default axis config — treemap doesn't use axes
			option.xAxis = null;
			option.yAxis = null;
			option.grid = null;
		}

		if (self.ReportType() == 'Radar') {
			var colors = (chartOptions.seriesColors && chartOptions.seriesColors.length)
				? chartOptions.seriesColors
				: (self.colorScheme().length ? self.colorScheme() : ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc949', '#af7aa1', '#ff9da7', '#9c755f', '#bab0ab']);

			// Identify which columns are indicators (numeric, non-grouped)
			var indicatorCols = [];
			_.forEach(reportData.Columns, function (col, i) {
				if (i > 0 && col.IsNumeric && !col.groupInGraph()) {
					indicatorCols.push({ index: i, name: chartColumnName(col) });
				}
			});

			if (indicatorCols.length < 2) {
				if (!self.activeDesign()) {
					toastr.error('Radar chart requires at least 2 numeric fields.');
				}
				return;
			}

			// Compute max per indicator across all rows for the indicator axis scale
			var maxPerIndicator = indicatorCols.map(function () { return 0; });
			_.forEach(reportData.Rows, function (row) {
				indicatorCols.forEach(function (ic, idx) {
					var v = parseFloat(row.Items[ic.index].Value) || 0;
					if (v > maxPerIndicator[idx]) maxPerIndicator[idx] = v;
				});
			});

			var indicator = indicatorCols.map(function (ic, idx) {
				return { name: ic.name, max: maxPerIndicator[idx] || 1 };
			});

			// Build series data — one entry per row (each row = one radar polygon)
			var radarSeriesData = [];
			_.forEach(reportData.Rows, function (row) {
				var label = row.Items[0].FormattedValue || row.Items[0].Value || '';
				var values = indicatorCols.map(function (ic) {
					return parseFloat(row.Items[ic.index].Value) || 0;
				});
				radarSeriesData.push({ value: values, name: label });
			});

			option.radar = {
				indicator: indicator,
				shape: 'polygon'
			};
			option.series = [{
				name: data.columns[0] ? data.columns[0].name : '',
				type: 'radar',
				data: radarSeriesData,
				areaStyle: { opacity: 0.15 }
			}];
			option.tooltip = { trigger: 'item' };
			option.color = colors;

			// Radar chart doesn't use cartesian axes
			option.xAxis = null;
			option.yAxis = null;
			option.grid = null;
		}

		if (self.ReportType() == 'Polar') {
			// Polar stacked bar — bars on a circular polar coordinate system
			var colors = (chartOptions.seriesColors && chartOptions.seriesColors.length)
				? chartOptions.seriesColors
				: (self.colorScheme().length ? self.colorScheme() : ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc949', '#af7aa1', '#ff9da7', '#9c755f', '#bab0ab']);

			var categoryData = data.rows.map(function (r) { return r[0]; });

			// Build one series per value column, each stacked on 'polar'
			var polarSeries = [];
			_.forEach(valColumns, function (c) {
				polarSeries.push({
					type: 'bar',
					name: c.column,
					data: data.rows.map(function (r) { return r[c.index]; }),
					coordinateSystem: 'polar',
					stack: 'polar',
					emphasis: { focus: 'series' }
				});
			});

			option.angleAxis = {};
			option.radiusAxis = {
				type: 'category',
				data: categoryData,
				z: 10
			};
			option.polar = {};
			option.series = polarSeries;
			option.tooltip = { trigger: 'item' };
			option.color = colors;

			// Polar chart doesn't use cartesian axes
			option.xAxis = null;
			option.yAxis = null;
			option.grid = null;
		}

		if (self.ReportType() == 'Gauge') {
			// Gauge / progress: first numeric field is the value, an optional second numeric field is the target (max)
			var gaugeCols = [];
			_.forEach(reportData.Columns, function (col, i) {
				if (col.IsNumeric && !col.groupInGraph()) gaugeCols.push(i);
			});
			var gaugeRow = reportData.Rows && reportData.Rows.length > 0 ? reportData.Rows[0] : null;
			if (gaugeCols.length === 0 || !gaugeRow) {
				if (!self.activeDesign()) {
					toastr.error('Gauge requires a numeric field with an aggregate.');
				}
				return;
			}
			var gaugeColor = (chartOptions.seriesColors && chartOptions.seriesColors.length)
				? chartOptions.seriesColors[0]
				: (self.colorScheme().length > 1 ? self.colorScheme()[1] : '#0d6efd');
			var gaugeFont = chartOptions.fontFamily || undefined;
			var gaugeTextColor = chartOptions.fontColor || '#333';
			var gaugeValueItem = gaugeRow.Items[gaugeCols[0]];
			var gaugeValue = parseFloat(gaugeValueItem.Value) || 0;
			var gaugeMin = parseFloat(self.gaugeOptions.min());
			if (isNaN(gaugeMin)) gaugeMin = 0;
			var gaugeMax = gaugeCols.length > 1 ? parseFloat(gaugeRow.Items[gaugeCols[1]].Value) : parseFloat(self.gaugeOptions.max());
			if (isNaN(gaugeMax) || gaugeMax <= gaugeMin) gaugeMax = Math.max(gaugeMin + 1, gaugeValue);
			var gaugePct = Math.round((gaugeValue - gaugeMin) / (gaugeMax - gaugeMin) * 100);
			var gaugeValueText = self.gaugeOptions.showPercent() ? gaugePct + '%' : (gaugeValueItem.FormattedValue || String(gaugeValue));
			var gaugeLabel = reportData.Columns[0].IsNumeric
				? (reportData.Columns[gaugeCols[0]].fieldLabel() || reportData.Columns[gaugeCols[0]].ColumnName)
				: (gaugeRow.Items[0].FormattedValue || gaugeRow.Items[0].Value || '');
			var gaugeMaxText = gaugeCols.length > 1 ? (gaugeRow.Items[gaugeCols[1]].FormattedValue || String(gaugeMax)) : String(gaugeMax);
			var gaugeTooltip = gaugeLabel + ': ' + (gaugeValueItem.FormattedValue || gaugeValue) + ' / ' + gaugeMaxText;
			var gaugeStyle = self.gaugeOptions.style() || 'gauge';
			var gaugeData = Math.min(Math.max(gaugeValue, gaugeMin), gaugeMax);

			if (gaugeStyle === 'bar') {
				option = {
					title: {
						text: gaugeValueText,
						subtext: gaugeLabel + (self.gaugeOptions.showPercent() ? '' : '  (' + gaugePct + '% of ' + gaugeMaxText + ')'),
						left: 'center',
						top: '18%',
						textStyle: { fontSize: 32, fontWeight: 'bold', fontFamily: gaugeFont, color: gaugeTextColor },
						subtextStyle: { fontSize: 13, fontFamily: gaugeFont, color: gaugeTextColor }
					},
					tooltip: { trigger: 'item', formatter: gaugeTooltip },
					grid: { left: '8%', right: '8%', top: '50%', bottom: '30%', containLabel: false },
					xAxis: { type: 'value', min: gaugeMin, max: gaugeMax, show: false },
					yAxis: { type: 'category', data: [gaugeLabel], show: false },
					series: [{
						type: 'bar',
						data: [gaugeData],
						barWidth: 28,
						showBackground: true,
						backgroundStyle: { color: '#e9ecef', borderRadius: 14 },
						itemStyle: { color: gaugeColor, borderRadius: 14 }
					}]
				};
			} else {
				var isHalf = gaugeStyle === 'half', isRing = gaugeStyle === 'ring', isProgress = isHalf || isRing;
				option = {
					title: option.title,
					tooltip: { trigger: 'item', formatter: gaugeTooltip },
					series: [{
						type: 'gauge',
						min: gaugeMin,
						max: gaugeMax,
						startAngle: isHalf ? 180 : (isRing ? 90 : 225),
						endAngle: isHalf ? 0 : (isRing ? -270 : -45),
						center: isHalf ? ['50%', '70%'] : ['50%', '55%'],
						radius: isHalf ? '100%' : '85%',
						progress: { show: true, roundCap: isProgress, width: isProgress ? 24 : 14, itemStyle: { color: gaugeColor } },
						axisLine: { roundCap: isProgress, lineStyle: { width: isProgress ? 24 : 14, color: [[1, '#e9ecef']] } },
						pointer: { show: !isProgress, itemStyle: { color: gaugeColor } },
						anchor: { show: !isProgress, size: 14, itemStyle: { borderWidth: 2, borderColor: gaugeColor } },
						axisTick: { show: !isProgress },
						splitLine: { show: !isProgress, length: 12 },
						splitNumber: 5,
						axisLabel: { show: !isProgress, distance: 22, fontFamily: gaugeFont, color: gaugeTextColor, formatter: function (v) { return Number(v).toLocaleString(undefined, { notation: 'compact', maximumFractionDigits: 1 }); } },
						title: { show: true, offsetCenter: [0, isHalf ? '20%' : (isRing ? '30%' : '90%')], fontSize: 14, fontFamily: gaugeFont, color: gaugeTextColor },
						detail: {
							valueAnimation: false,
							offsetCenter: [0, isHalf ? '-15%' : (isRing ? '-5%' : '62%')],
							fontSize: 30,
							fontWeight: 'bold',
							fontFamily: gaugeFont,
							color: gaugeTextColor,
							formatter: function () { return gaugeValueText; }
						},
						data: [{ value: gaugeData, name: gaugeLabel + (isProgress && !self.gaugeOptions.showPercent() ? '\n' + gaugePct + '% of ' + gaugeMaxText : '') }]
					}]
				};
			}
			if (chartOptions.backgroundColor) option.backgroundColor = chartOptions.backgroundColor;
		}

		if (self.ReportType() == 'Funnel') {
			var funnelValCol = valColumns.length > 0 ? valColumns[0] : null;
			if (!funnelValCol) {
				if (!self.activeDesign()) {
					toastr.error('Funnel requires a category field and a numeric field with an aggregate.');
				}
				return;
			}
			var funnelData = data.rows.map(function (r, idx) {
				return { name: r[0], value: r[funnelValCol.index], rowIndex: idx };
			});
			var funnelTop = _.max(funnelData.map(function (d) { return d.value || 0; })) || 1;
			var funnelShowPercent = self.funnelOptions.showPercent();
			// stage values use the value field's format (currency, decimals...) like the other charts' axes
			var funnelValue = function (v) { return yAxisFormatter ? yAxisFormatter(v) : Number(v || 0).toLocaleString(); };
			option.series = [{
				name: funnelValCol.column,
				type: 'funnel',
				left: '10%',
				width: '80%',
				top: chartOptions.title ? 40 : 20,
				bottom: 20,
				minSize: '25%',
				sort: self.funnelOptions.sort() || 'descending',
				gap: 2,
				label: {
					show: true,
					position: 'inside',
					color: '#fff',
					textBorderColor: 'rgba(0, 0, 0, 0.35)',
					textBorderWidth: 2,
					fontFamily: chartOptions.fontFamily || undefined,
					fontSize: Number(chartOptions.fontSize) || 12,
					formatter: function (p) {
						return p.name + ': ' + (funnelShowPercent ? Math.round((p.value || 0) / funnelTop * 100) + '%' : funnelValue(p.value));
					}
				},
				itemStyle: { borderColor: '#fff', borderWidth: 1 },
				data: funnelData
			}];
			option.tooltip = { trigger: 'item', formatter: function (p) { return p.name + ': ' + funnelValue(p.value); } };
			// each stage is already labelled inside the funnel
			option.legend = { show: false };
			option.xAxis = null;
			option.yAxis = null;
			option.grid = null;
		}

		chart.off('finished');
		chart.on('finished', function () {
			var img = chart.getDataURL({
				type: 'png',
				pixelRatio: 2,
				backgroundColor: chartOptions.backgroundColor || '#fff'
			});
			self.ChartData(img);
			window.chartImageUrl = img;
		});

		var noAxisChart = ['Pie', 'Treemap', 'Radar', 'Polar', 'Gauge', 'Funnel'].indexOf(self.ReportType()) >= 0;
		if (['Treemap', 'Radar', 'Polar', 'Gauge'].indexOf(self.ReportType()) < 0) {
			chart.off('click');
			chart.on('click', function (params) {
				var rowIndex = params && params.data && params.data.rowIndex != null ? params.data.rowIndex
					: (params && params.dataIndex != null ? (chartRowMap ? chartRowMap[params.dataIndex] : params.dataIndex) : -1);
				if (rowIndex >= 0) {
					self.ChartDrillDownData(null);
					self.ReportResult().ReportData().Rows[rowIndex].expand();
					$("#drilldownModal").modal('show');
				}
			});
		}

		if (yAxisFormatter && !noAxisChart) {
			var isHorizontalBar = self.barChartHorizontal() === true && self.ReportType() === 'Bar';
			if (isHorizontalBar) {
				// For horizontal bars, value axis is xAxis
				option.xAxis = option.xAxis || {};
				option.xAxis.axisLabel = option.xAxis.axisLabel || {};
				option.xAxis.axisLabel.formatter = yAxisFormatter;
			} else {
				option.yAxis = option.yAxis || {};
				option.yAxis.axisLabel = option.yAxis.axisLabel || {};
				option.yAxis.axisLabel.formatter = yAxisFormatter;
			}

			// Also format tooltip values to match
			var existingTooltip = option.tooltip || {};
			if (existingTooltip.trigger === 'axis') {
				option.tooltip.valueFormatter = yAxisFormatter;
			}
		}

		// Show Small Values On Label: value labels on bars and line points
		if (chartOptions.showSmallValuesOnLabel && !noAxisChart) {
			var labelHorizontal = self.barChartHorizontal() === true && self.ReportType() === 'Bar';
			_.forEach(option.series, function (s) {
				if (s.type !== 'bar' && s.type !== 'line') return;
				s.label = {
					show: true,
					position: s.type === 'bar' && labelHorizontal ? 'right' : (s.type === 'bar' && s.stack ? 'inside' : 'top'),
					fontSize: Math.max(9, (Number(chartOptions.fontSize) || 12) - 1),
					color: chartOptions.fontColor || undefined,
					formatter: function (p) {
						var v = Array.isArray(p.value) ? p.value[p.value.length - 1] : p.value;
						if (v === null || v === undefined || v === '') return '';
						return yAxisFormatter ? yAxisFormatter(v) : Number(v).toLocaleString();
					}
				};
			});
		}

		// Apply saved dimensions
		if (self.ReportMode() != 'print') retrieveDimensions();

		// In live preview mode, override dimensions to fit the preview container
		if (self.activeDesign() && $('#modal-reportbuilder:visible').length > 0) {
			chartOptions.width = '100%';
			chartOptions.height = '350px';
			chartDiv.style.width = '100%';
			chartDiv.style.maxWidth = '100%';
			chartDiv.style.height = '350px';
			chartDiv.style.minHeight = '300px';
			chartDiv.style.overflow = 'hidden';
		}
		chartOptions.hAxis = { titleTextStyle: { color: self.chartOptions().fontColor }, textStyle: { color: self.chartOptions().fontColor } }; chartOptions.vAxis = { titleTextStyle: { color: self.chartOptions().fontColor }, textStyle: { color: self.chartOptions().fontColor } };
		if (!chartOptions.showGridlines) { chartOptions.hAxis.gridlines = { color: 'none' }; chartOptions.vAxis.gridlines = { color: 'none' }; }
		if (!chartOptions.showXAxisLabel) { chartOptions.hAxis.textPosition = 'none'; }
		if (!chartOptions.showYAxisLabel) { chartOptions.vAxis.textPosition = 'none'; }
		if (!chartOptions.showSmallValuesOnLabel) {
			chartOptions.annotations = {
				alwaysOutside: true,
				textStyle: {
					fontSize: 12,
					auraColor: 'none',
					color: '#555'
				},
				boxStyle: {
					stroke: '#ccc',
					strokeWidth: 1,
					gradient: {
						color1: '#f3e5f5',
						color2: '#f3e5f5',
						x1: '0%', y1: '0%',
						x2: '100%', y2: '100%'
					}
				}
			}
		}
		// In live preview, float tooltip above the container so it doesn't get clipped
		if (self.activeDesign() && option.tooltip) {
			option.tooltip.appendToBody = true;
			delete option.tooltip.confine;
		}

		// ECharts' default margins (60px top, 70px bottom, 10% sides) leave a small chart mostly empty
		if (option.grid) {
			var legendPos = chartOptions.legendPosition;
			var legendShown = option.legend && option.legend.show;
			var gridFont = Number(chartOptions.fontSize) || 12;
			var sideLegend = legendShown && (legendPos === 'right' || legendPos === 'left')
				? Math.ceil((_.max(_.map(option.series, function (s) { return String(s.name || '').length; })) || 0) * gridFont * 0.6) + 40 : 0;
			option.grid = $.extend({}, option.grid, {
				left: 10 + (legendPos === 'left' ? sideLegend : 0),
				right: 16 + (legendPos === 'right' ? sideLegend : 0),
				top: 10 + (option.title ? gridFont + 14 : 0) + (legendShown && !sideLegend && legendPos !== 'bottom' ? gridFont + 14 : 0) + (chartOptions.showSmallValuesOnLabel ? gridFont + 6 : 0),
				bottom: 8 + (legendShown && legendPos === 'bottom' ? gridFont + 14 : 0)
			});
		}

		chart.setOption(option);
		chart.resize();

		// In live preview, the modal container may still be resizing — do a delayed resize
		if (self.activeDesign()) {
			setTimeout(function () { chart.resize(); }, 300);
		}

		// Enable edge-drag resize for non-map charts
		setupResizeHandlers();
	};

	ko.computed(function () {
		var h = self.barChartHorizontal();
		var s = self.barChartStacked();
		var d = self.pieChartDonut();
		var a = self.lineChartArea();
		var c = self.comboChartType();
		ko.toJS(self.gaugeOptions);
		ko.toJS(self.funnelOptions);
		self.DrawChart();
	});

	self.loadFolders = function (folderId) {
		// Load folders
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetFolders",
				model: JSON.stringify({
					adminMode: self.adminMode(),
					applyClientInAdmin: self.appSettings.useClientIdInAdmin
				})
			}
		}).done(function (folders) {
			if (folders.d) { folders = folders.d; }
			if (folders.result) { folders = folders.result; }
			folders = _.filter(folders, function (f) {
				return self.adminMode() || !f.ShowAdminOnly;
			});
			_.each(folders, function (f) {
				f.isSelected = ko.observable(false);
				f.children = ko.observableArray([]);     
				f.isSelected.subscribe(function (val) {
					var reportsInFolder = _.filter(self.SavedReports(), function (r) { return r.folderId == f.Id; });
					_.each(reportsInFolder, function (r) {
						if (r.isSelected) r.isSelected(val);
					});
				});
			});
			// Flat → tree
			var folderMap = {};
			_.each(folders, function (f) { folderMap[f.Id] = f; });
			_.each(folders, function (f) { f.children([]); });
			var rootFolders = [];
			_.each(folders, function (f) {
				if (f.ParentFolderId && folderMap[f.ParentFolderId]) {
					folderMap[f.ParentFolderId].children.push(f);
				} else {
					rootFolders.push(f);
				}
			});
			_.each(folders, function (f) {
				var names = [], cur = f, guard = 0;
				while (cur && guard++ < 20) {
					names.unshift(cur.FolderName);
					cur = cur.ParentFolderId ? folderMap[cur.ParentFolderId] : null;
				}
				f.FolderPath = names.join(' › ');
			});
			folders.sort(function (a, b) { return a.FolderPath.localeCompare(b.FolderPath); });
			self.rootFolders(rootFolders);   
			self.SelectedFolder(null);
			if (folderId) {
				var match = _.filter(folders, function (x) { return x.Id == folderId; });
				if (match.length > 0) {
					self.SelectedFolder(match[0]);
				}
			}
			self.allFolders = folders;
			if (self.foldersShown) self.showFolders(self.SavedReports());
		});
	};

	self.editLinkField = ko.observable();
	self.editFieldOptions = ko.observable();

	self.setupField = function (e) {
		if (typeof e.fieldSettings !== 'object' || e.fieldSettings === null) {
			e.fieldSettings = JSON.parse(e.fieldSettings || "{}");
		}
		e.selectedFieldName = ko.observable(e.tableName + " > " + e.fieldName + (e.jsonColumnName ? ' > ' + e.jsonColumnName : ''));
		e.selectedFilterName = e.tableName + " > " + (e.fieldLabel || e.fieldName) + (e.jsonColumnName ? ' > ' + e.jsonColumnName : '');
		if (e.fieldId === 0 && e.dynamicTableId != null) {
			e.fieldAggregateWithDrilldown = ['Only in Detail','Max', 'Count'];
		} else {
			e.fieldAggregateWithDrilldown = e.fieldAggregate.concat('Only in Detail').concat('Group in Detail').concat('Pivot').concat('Max').concat('Csv');
		}
		e.selectedAggregate = ko.observable(e.fieldSettings.matrixAgg || e.aggregateFunction);
		e.aggregateVersion = ko.observable(0);
		e.matrixRole = ko.observable(e.fieldSettings.matrixRole || '');
		e.filterOnFly = ko.observable(e.filterOnFly);
		e.disabled = ko.observable(e.disabled);
		e.groupInGraph = ko.observable(e.groupInGraph);
		e.dontSubTotal = ko.observable(e.dontSubTotal);
		e.hideInDetail = ko.observable(e.hideInDetail);
		e.linkField = ko.observable(e.linkField);
		e.linkFieldItem = new linkFieldViewModel(e.linkFieldItem, options, self.adminMode, self.SavedReports, function() { return self.allFolders || []; }, self, e);
		e.isFormulaField = ko.observable(e.isFormulaField);
		e.functionId = ko.observable(e.functionId);
		e.functionConfig = e.fieldSettings.functionConfig || {};
		e.customSqlField = e.fieldSettings.customSqlField || {};
		e.fieldFormat = ko.observable(e.fieldFormat);
		e.fieldLabel = ko.observable(e.fieldLabel);
		e.decimalPlaces = ko.observable(e.decimalPlaces);
		e.currencyFormat = ko.observable(e.fieldSettings.currencyFormat || '');
		e.dateFormat = ko.observable(e.fieldSettings.dateFormat || '');
		e.customDateFormat = ko.observable(e.fieldSettings.customDateFormat || '');
		e.fieldLabel2 = ko.observable(e.fieldSettings.fieldLabel2 || '');
		e.drillDataFormat = ko.observable(e.fieldSettings.drillDataFormat || '');
		e.seriesType = ko.observable(e.fieldSettings.seriesType || 'bars');
		e.formulaType = e.fieldSettings.formulaType || 'build';
		e.sharedCustomFieldId = ko.observable(e.fieldSettings.sharedCustomFieldId || 0);
		e.sharedFormat = e.fieldSettings.sharedFormat;
		e.fieldAlign = ko.observable(e.fieldAlign);
		e.fontColor = ko.observable(e.fontColor);
		e.backColor = ko.observable(e.backColor);
		e.headerFontColor = ko.observable(e.headerFontColor);
		e.headerBackColor = ko.observable(e.headerBackColor);
		e.fontBold = ko.observable(e.fontBold);
		e.headerFontBold = ko.observable(e.headerFontBold);
		e.headerAlign = ko.observable(e.fieldSettings.headerAlign || '');
		e.fieldWidth = ko.observable(e.fieldWidth);
		e.fieldConditionOp = ko.observable(e.fieldConditionOp);
		e.fieldConditionVal = e.fieldConditionVal && Array.isArray(e.fieldConditionVal) ? e.fieldConditionVal : JSON.parse(e.fieldConditionVal || '[]');
		e.fieldCondtionalFormats = ko.observableArray([]);
		e.jsonColumnName = e.jsonColumnName;
		e.isJsonColumn = e.jsonColumnName ? true : false;
		e.uiId = generateUniqueId();
		e._outerGroup = e.fieldSettings.outerGroup
		e.outerGroup = ko.observable(e.fieldSettings.outerGroup == true);
		e.outerGroupShowLabel = ko.observable(e.fieldSettings.outerGroupShowLabel !== false);
		e.groupSlicer = ko.observable(e.fieldSettings.groupSlicer === true);
		e.groupSlicerOptions = ko.observableArray(e.fieldSettings.groupSlicerOptions && e.fieldSettings.groupSlicerOptions.length
			? e.fieldSettings.groupSlicerOptions.slice(0, drSlicerMax) : drGroupSlicerDefaults.slice());
		e.groupSlicerChoices = ko.pureComputed(function () {
			var available = e.fieldAggregateWithDrilldown || e.fieldAggregate || [];
			return _.filter(drGroupSlicerChoices, function (x) { return available.indexOf(x) >= 0; });
		});
		e.visibleGroupSlicerOptions = ko.pureComputed(function () {
			var choices = e.groupSlicerChoices();
			return _.filter(e.groupSlicerOptions(), function (x) { return choices.indexOf(x) >= 0; });
		});
		e.toggleGroupSlicerOption = function (option) {
			if (e.groupSlicerOptions.indexOf(option) >= 0) {
				e.groupSlicerOptions.remove(option);
			} else {
				var kept = e.groupSlicerOptions().length >= drSlicerMax ? e.groupSlicerOptions().slice(1) : e.groupSlicerOptions();
				e.groupSlicerOptions(_.sortBy(kept.concat([option]), function (x) { return drGroupSlicerChoices.indexOf(x); }));
			}
		};
		e.applyGroupSlicer = function (option) {
			if (!e.selectedAggregate || e.selectedAggregate() === option) return;
			var wasDirty = self.isDirty();
			e.selectedAggregate(option);
			self.runWithoutSaving(wasDirty);
		};
		e.groupSlicer.subscribe(function () { self.markFormatDirty(); });
		e.groupSlicerOptions.subscribe(function () { self.markFormatDirty(); });
		e.totalRowAggregate = ko.observable(e.fieldSettings.totalRowAggregate || 'Sum');
		var _numericFormats = ['Int', 'Decimal', 'Currency', 'Double', 'Integer', 'Number', 'Days', 'Hours', 'Minutes', 'Seconds'];
		e.totalRowAggregateOptions = ko.computed(function () {
			return _numericFormats.indexOf(e.fieldFormat() && e.fieldFormat() != 'Auto' ? e.fieldFormat() : e.fieldType) >= 0
				? ['Sum', 'Count', 'Count Distinct', 'Avg', 'Max', 'Min']
				: ['Count', 'Count Distinct', 'Avg', 'Max', 'Min'];
		});
		e.totalRowAggregateOptions.subscribe(function (newOptions) {
			if (newOptions.indexOf(e.totalRowAggregate()) < 0) {
				e.totalRowAggregate(newOptions[0]);
			}
		});

		e.applyAllHeaderFontColor = ko.observable(false);
		e.applyAllHeaderBackColor = ko.observable(false);
		e.applyAllFontColor = ko.observable(false);
		e.applyAllBackColor = ko.observable(false);
		e.applyAllBold = ko.observable(false);
		e.applyAllHeaderBold = ko.observable(false);
		e.applyAllHeaderAlign = ko.observable(false);
		e.applyAllDontSubTotal = ko.observable(false);
		e.applyAllTotalRowAggregate = ko.observable(false);
		e.addConditionalFormatSetting = function (f) {
			f = f || {};
			var filter = new filterGroupViewModel({ isRoot: true, parent: self, options: options });
			filter.AddFilter({
				FieldId: e.fieldId,
				Operator: f.operator || '',
				Value1: f.value || '',
				Value2: f.value2 || '',
				Valuetime: f.valuetime || '',
				Valuetime2: f.valuetime2 || '',
				IsConditionalFilter: true,
				fieldName: e.fieldName,
				fieldFormat: e.fieldFormat()
			});
			e.fieldCondtionalFormats.push({
				fontColor: ko.observable(f.fontColor || ''),
				backColor: ko.observable(f.backColor || ''),
				fontBold: ko.observable(f.fontBold === true ? true : false),
				filter: filter
			});
		};
		e.removeSetting = function (setting) {
			e.fieldCondtionalFormats.remove(setting);
		};
		e.toggleDisable = function () {
			if (!e.disabled() && self.enabledFields().length < 2) return;
			e.disabled(!e.disabled());
		}

		
		var formulaItems = [];
		_.forEach(e.formulaItems || [], function (e) {
			formulaItems.push(new formulaFieldViewModel({
				tableId: e.tableId,
				fieldId: e.fieldId || 0,
				isParenthesesStart: e.setupFormula ? e.setupFormula.isParenthesesStart() : e.isParenthesesStart,
				isParenthesesEnd: e.setupFormula ? e.setupFormula.isParenthesesEnd() : e.isParenthesesEnd,
				formulaOperation: e.setupFormula ? e.setupFormula.formulaOperation() : e.formulaOperation,
				constantValue: e.setupFormula ? e.setupFormula.constantValue() : e.constantValue,
				parameterId: e.setupFormula ? e.setupFormula.parameterId() : e.parameterId
			}));
		});

		e.formulaItems = ko.observableArray(formulaItems);
		e.setupFormula = new formulaFieldViewModel();

		if (e.isFormulaField()) {
			self.additionalAggregateOptions(e, e.fieldFormat());
			e.editFormulaField = function () {
				self.editFormulaField(e);
			}
			e.duplicateFormulaField = function () {
				self.duplicateFormulaField(e);
			}
		}

		e.setupLinkField = function () {
			self.editLinkField(e);
			if (options.linkModal) options.linkModal.modal('show');
		}

		e.removeLinkField = function () {
			e.linkField(false);
			e.linkFieldItem.clear();
			if (options.linkModal) options.linkModal.modal('hide');
		}

		e.saveLinkField = function () {
			if (!e.linkFieldItem.validateLink()) {
				toastr.error("Please correct validation issues");
				return;
			}
			e.linkField(true);
			if (options.linkModal) options.linkModal.modal('hide');
		}

		e.setupFieldOptions = function () {
			self.currentFieldOptions = {
				fieldFormat: e.fieldFormat(),
				fieldLabel: e.fieldLabel(),
				decimalPlaces: e.decimalPlaces(),
				dateFormat: e.dateFormat(),
				currencyFormat: e.currencyFormat(),
				customDateFormat: e.customDateFormat(),
				fieldLabel2: e.fieldLabel2(),
				fieldAlign: e.fieldAlign(),
				fontColor: e.fontColor(),
				backColor: e.backColor(),
				headerFontColor: e.headerFontColor(),
				headerBackColor: e.headerBackColor(),
				fontBold: e.fontBold(),
				headerFontBold: e.headerFontBold(),
				headerAlign: e.headerAlign(),
				outerGroupShowLabel: e.outerGroupShowLabel(),
				groupSlicer: e.groupSlicer(),
				groupSlicerOptions: e.groupSlicerOptions().slice(),
				fieldWidth: e.fieldWidth(),
				fieldConditionOp: e.fieldConditionOp(),
				fieldConditionVal: e.fieldConditionVal,
				drillDataFormat: e.drillDataFormat(),
				seriesType: e.seriesType(),
				totalRowAggregate: e.totalRowAggregate()
			}

			e.fieldCondtionalFormats([]);

			if (e.fieldConditionVal && e.fieldConditionVal.length) {
				e.fieldConditionVal.forEach(function (f) {
					e.addConditionalFormatSetting(f);
				});
			}

			self.editFieldOptions(e);
			if (options.fieldOptionsModal) options.fieldOptionsModal.modal('show');			
		}

		e.saveFieldOptions = function () {
			if (!self.validateFieldOptions()) {
				toastr.error("Please correct validation issues");
				return;
			}
			_.forEach(self.SelectedFields(), function (f) {
				if (e.applyAllHeaderFontColor()) f.headerFontColor(e.headerFontColor());
				if (e.applyAllHeaderBackColor()) f.headerBackColor(e.headerBackColor());
				if (e.applyAllFontColor()) f.fontColor(e.fontColor());
				if (e.applyAllBackColor()) f.backColor(e.backColor());
				if (e.applyAllBold()) f.fontBold(e.fontBold());
				if (e.applyAllHeaderBold()) f.headerFontBold(e.headerFontBold());
				if (e.applyAllHeaderAlign() && f.headerAlign) f.headerAlign(e.headerAlign());
				if (e.applyAllDontSubTotal()) f.dontSubTotal(e.dontSubTotal());
				if (e.applyAllTotalRowAggregate()) f.totalRowAggregate(e.totalRowAggregate());
			});

			e.fieldConditionVal = [];
			e.fieldCondtionalFormats().forEach(function (fmt) {
				var f = fmt.filter.Filters()[0];
				e.fieldConditionVal.push({
					value: f.Operator() == "in" || f.Operator() == "not in" ? f.ValueIn().join(",") : (f.Operator().indexOf("blank") >= 0 || f.Operator() == 'all' ? "blank" : f.Value()),
					value2: f.Value2(),
					valueIn: f.ValueIn(),
					fontColor: fmt.fontColor(),
					backColor: fmt.backColor(),
					fontBold: fmt.fontBold(),
					operator: f.Operator()
				});
			});
			if (self.matrixFormatVersion) self.matrixFormatVersion(self.matrixFormatVersion() + 1);

			if (options.fieldOptionsModal) options.fieldOptionsModal.modal('hide');
		}

		e.cancelFieldOptions = function () {
			e.fieldFormat(self.currentFieldOptions.fieldFormat);
			e.fieldLabel(self.currentFieldOptions.fieldLabel);
			e.fieldAlign(self.currentFieldOptions.fieldAlign);
			e.decimalPlaces(self.currentFieldOptions.decimalPlaces);
			e.currencyFormat(self.currentFieldOptions.currencyFormat);
			e.dateFormat(self.currentFieldOptions.dateFormat);
			e.customDateFormat(self.currentFieldOptions.customDateFormat);
			e.fieldLabel2(self.currentFieldOptions.fieldLabel2);
			e.drillDataFormat(self.currentFieldOptions.drillDataFormat);
			e.seriesType(self.currentFieldOptions.seriesType);
			e.totalRowAggregate(self.currentFieldOptions.totalRowAggregate);
			e.fontColor(self.currentFieldOptions.fontColor);
			e.backColor(self.currentFieldOptions.backColor);
			e.headerFontColor(self.currentFieldOptions.headerFontColor);
			e.headerBackColor(self.currentFieldOptions.headerBackColor);
			e.fontBold(self.currentFieldOptions.fontBold);
			e.headerFontBold(self.currentFieldOptions.headerFontBold);
			e.headerAlign(self.currentFieldOptions.headerAlign || '');
			e.outerGroupShowLabel(self.currentFieldOptions.outerGroupShowLabel !== false);
			e.groupSlicer(self.currentFieldOptions.groupSlicer === true);
			e.groupSlicerOptions(self.currentFieldOptions.groupSlicerOptions || drGroupSlicerDefaults.slice());
			e.fieldWidth(self.currentFieldOptions.fieldWidth);
			e.fieldConditionOp(self.currentFieldOptions.fieldConditionOp);
			e.fieldConditionVal = self.currentFieldOptions.fieldConditionVal;
			if (options.fieldOptionsModal) options.fieldOptionsModal.modal('hide');
		}

		_.forEach(['fieldAlign', 'fieldFormat', 'fieldLabel', 'fieldLabel2', 'decimalPlaces', 'currencyFormat', 'dateFormat', 'customDateFormat',
			'fontColor', 'backColor', 'headerFontColor', 'headerBackColor', 'fontBold', 'headerFontBold', 'headerAlign', 'fieldWidth',
			'outerGroup', 'outerGroupShowLabel', 'dontSubTotal', 'totalRowAggregate'], function (key) {
			if (ko.isObservable(e[key])) e[key].subscribe(function () { self.markFormatDirty(); });
		});

		return e;
	};

	self.PopulateReport = function (report, filterOnFly, reportSeries) {
		self._suppressReportChanged = true;

		self.ReportID(report.ReportID);
		self.mapRegion('');
		self.otherMapRegion('');
		if (report.ReportType.indexOf('Map') == 0) {
			self.ReportType('Map');
			var reportTokens = report.ReportType.split('|');
			if (reportTokens.length > 1) {
				var regionToken = reportTokens[1];
				if (regionToken.indexOf('Other:') === 0) {
					self.mapRegion('Other');
					self.otherMapRegion(regionToken.substring(6));
				} else {
					self.mapRegion(regionToken);
				}
			}
		} else {
			self.ReportType(report.ReportType);
		}

		self.OuterGroupColumns([]);
		self.AdditionalSeries([]);
		self.ReportName(report.ReportName);
		self.ReportDescription(report.ReportDescription);
		self.FolderID(report.FolderID);

		self.ChosenFields([]);
		self.SelectFields([]);
		self.SelectedField(null);

		self.manageAccess.clientId(report.ClientId);
		self.manageAccess.setupList(self.manageAccess.users, report.UserId || '');
		self.manageAccess.setupList(self.manageAccess.userRoles, report.UserRoles || '');
		self.manageAccess.setupList(self.manageAccess.viewOnlyUserRoles, report.ViewOnlyUserRoles || '');
		self.manageAccess.setupList(self.manageAccess.viewOnlyUsers, report.ViewOnlyUserId || '');
		self.manageAccess.setupList(self.manageAccess.deleteOnlyUserRoles, report.DeleteOnlyUserRoles || '');
		self.manageAccess.setupList(self.manageAccess.deleteOnlyUsers, report.DeleteOnlyUserId || '');

		self.IncludeSubTotal(report.IncludeSubTotals);
		self.EditFiltersOnReport(report.EditFiltersOnReport);
		self.ShowUniqueRecords(report.ShowUniqueRecords);
		self.OnlyTop(report.OnlyTop);
		self.maxRecords(report.OnlyTop != null);
		self.AggregateReport(report.IsAggregateReport);
		self.ShowDataWithGraph(report.ShowDataWithGraph);
		self.ShowAdminOnly(report.ShowAdminOnly);
		self.ShowOnDashboard(report.ShowOnDashboard);
		self.SortByField(report.SortBy);
		self.SortDesc(report.SortDesc);
		self.pager.sortColumn('');
		self.pager.sortDescending(report.SortDesc);
		var match = _.find(self.SavedReports(), { reportId: report.ReportID }) || { canEdit: false };
		self.CanEdit(report.canEdit || self.adminMode());
		self.FilterGroups([]);
		self.AdditionalSeries([]);
		self.SortFields([]);
		self.scheduleBuilder.fromJs(report.Schedule);
		self.HideReportHeader(report.HideReportHeader);
		self.HideReportFooter(report.HideReportFooter);
		self.isSubReportOnly(report.IsSubReportOnly || false);
		self.useReportHeader(report.UseReportHeader && !report.HideReportHeader);
		self.useReportFooter(report.UseReportFooter && !report.HideReportFooter);

		var reportSettings = JSON.parse(report.ReportSettings || "{}");
		self.selectedStyle(reportSettings.SelectedStyle || 'default');
		self.ShowExpandOption(reportSettings.ShowExpandOption === true ? true : false);
		var bdf = report.BypassDataFilters || "";
		self.bypassEnabled(bdf !== "");
		self.bypassMode(bdf === "/all/" || !bdf ? "all" : "specific");
		self.bypassSpecificIds(bdf && bdf !== "/all/" ? bdf.split(",").filter(Boolean) : []);
		self.DontExecuteOnRun(reportSettings.DontExecuteOnRun === true ? true : false);
		self.ShowFilterDetails(reportSettings.ShowFilterDetails === true ? true : false);
		self.HideReportName(reportSettings.HideReportName === true);
		_.forEach(self.matrixOptions, function (o, k) { o(!reportSettings.matrixOptions || reportSettings.matrixOptions[k] !== false); });
		self._matrixSaved = null;
		self._dateSlicerConfig = reportSettings.dateSlicers || [];
		self.barChartHorizontal(reportSettings.barChartHorizontal === true ? true : false);
		self.barChartStacked(reportSettings.barChartStacked === true ? true : false);
		self.pieChartDonut(reportSettings.pieChartDonut === true ? true : false);
		self.lineChartArea(reportSettings.lineChartArea === true ? true : false);
		self.comboChartType(reportSettings.comboChartType || 'bars');
		self.loadChartTypeOptions(reportSettings);
		if (reportSettings.heatMapOptions) {
			self.heatMapOptions.showMarker(reportSettings.heatMapOptions.showMarker);
			self.heatMapOptions.gradient1(reportSettings.heatMapOptions.gradient1);
			self.heatMapOptions.gradient2(reportSettings.heatMapOptions.gradient2);
			self.heatMapOptions.gradient3(reportSettings.heatMapOptions.gradient3);
			self.heatMapOptions.baseLayer(reportSettings.heatMapOptions.baseLayer);
		};
		if (reportSettings.chartOptions) self.chartOptions(reportSettings.chartOptions);
		if (reportSettings.tableSettings) self.tableSettings(reportSettings.tableSettings);
		self.loadHeaderStyle();
		if (reportSettings.kpiSettings && Object.keys(reportSettings.kpiSettings).length > 0) {
			var kpisetting = reportSettings.kpiSettings;
			self.kpiSettings().fontSize(kpisetting.fontSize);
			self.kpiSettings().alignment(kpisetting.alignment);
			self.kpiSettings().verticalAlignment(kpisetting.verticalAlignment || "top");
			self.kpiSettings().fontColor(kpisetting.fontColor);
			self.kpiSettings().backColor(kpisetting.backColor);
			self.kpiSettings().positiveColor(kpisetting.positiveColor);
			self.kpiSettings().negativeColor(kpisetting.negativeColor);
			self.kpiSettings().numberFormat(kpisetting.numberFormat);
			self.kpiSettings().shortFormat(kpisetting.shortFormat);
			self.kpiSettings().currencySymbol(kpisetting.currencySymbol);
		}
		self.IncludeColumnTotal(reportSettings.includeColumnTotal);
		self.totalRowFormat(reportSettings.totalRowFormat || 'row');
		self.subTotalPerGroup(reportSettings.subTotalPerGroup === true);
		self.outerGroupLayout(reportSettings.outerGroupLayout || 'separate');
		self.outerGroupPageBreak(reportSettings.outerGroupPageBreak === true);
		self.outerGroupBandStyles(_.map(reportSettings.outerGroupBandStyles && reportSettings.outerGroupBandStyles.length ? reportSettings.outerGroupBandStyles : self.defaultBandStyles(), self.makeBandStyle));
		self.setGroupHeadingStyle(reportSettings.outerGroupHeadingStyle);
		self.noHeaderRow(reportSettings.noHeaderRow);
		self.noDashboardBorders(reportSettings.noDashboardBorders);
		self.widgetBorder(reportSettings.widgetBorder || '');
		self.widgetBorderColor(reportSettings.widgetBorderColor || '');
		self.showPriorInKpi(reportSettings.showPriorInKpi);
		self.PivotColumns(reportSettings.PivotColumns || null);
		self.PivotColumnsWidth(reportSettings.PivotColumnsWidth || null);
		self.reportHtml(decodeURIComponent(reportSettings.reportHtml || ''));
		var savedReportHeaderId = (report.HideReportHeader || reportSettings.ReportHeaderId === -1)
			? -1 : (reportSettings.ReportHeaderId || 0);
		self.ReportHeaderId(savedReportHeaderId);
		self.UseCustomReportHeader(reportSettings.UseCustomReportHeader === true);
		self.customReportHeaderHtml(decodeURIComponent(reportSettings.CustomReportHeaderHtml || ''));
		self.loadReportHeadersList().always(function () {
			if (self.ReportHeaderId() !== savedReportHeaderId) self.ReportHeaderId(savedReportHeaderId);
		});
		if (self.UseCustomReportHeader()) { setTimeout(self.toggleCustomReportHeader, 0); }
		self.cardView(reportSettings.cardView === true ? true : false);
		self.dontGroupCustom(reportSettings.dontGroupCustom === true ? true : false);
		var loadedSubReports = (reportSettings.subReports || []).map(function (sr) {
			var report = self.SavedReports().find(function (r) { return r.reportId === sr.reportId; });
			sr.isSubReportOnly = ko.observable(report && report.isSubReportOnly ? report.isSubReportOnly() : false);
			sr.hideTitle = ko.observable(sr.hideTitle || false);
			sr.hidePager = ko.observable(sr.hidePager || false);
			return sr;
		});
		var linkedFields = self.linkedReportFields();
		var isLinked = function (sr, l) { return l.reportId == sr.reportId && (l.fieldId || 0) == (sr.fieldId || 0); };
		_.forEach(loadedSubReports, function (sr) {
			if (_.some(linkedFields, function (l) { return isLinked(sr, l); })) return;
			var free = _.filter(linkedFields, function (l) {
				return l.reportId == sr.reportId && !_.some(loadedSubReports, function (x) { return isLinked(x, l); });
			});
			if (free.length == 1) sr.fieldId = free[0].fieldId;
		});
		self.subReports(loadedSubReports);
		self.customJoins(reportSettings.customJoins || []);
		var savedBaseTableId = reportSettings.customJoinsBaseTableId || null;
		if (savedBaseTableId) self.joinBaseTables([{ id: parseInt(savedBaseTableId), name: '' }]);
		self.baseTableIdOverride(savedBaseTableId ? parseInt(savedBaseTableId) : null);
		if (self.subReports().length <= 0) {
			self.DefaultPageSize(reportSettings.DefaultPageSize || 30);
			self.changePageSize(self.DefaultPageSize() != '30');
		}
		setTimeout(function () { self.isDirty(false); self._suppressReportChanged = false; }, 500);
		
		if (self.ReportMode() == "execute" || self.ReportMode() == "linked") {
			self.initReportHeaderForRun();
			if (self.useReportFooter()) {
				self.footerDesigner.init(true);
			}
		}

		var filterFieldsOnFly = [];

		function addSavedFilters(filters, group) {
			if (!filters || filters.length == 0) return;

			_.forEach(filters, function (e) {
				if (!e.FieldId && !e.FilterSettings) {
					group = (group == null) ? self.FilterGroups()[0] : group.AddFilterGroup({ AndOr: e.AndOr });
				}
				else if (filterFieldsOnFly.indexOf(e.FieldId) < 0) {
					var onFly = _.filter(self.SelectedFields(), function (x) { return x.filterOnFly() == true && x.fieldId == e.FieldId; }).length > 0;
					if (onFly) filterFieldsOnFly.push({ fieldId: e.FieldId });

					if (group == null) group = self.FilterGroups()[0];
					group.AddFilter(e, onFly, self.isPrintPage());
				}

				addSavedFilters(e.Filters, group);
			});
		}

		if (filterOnFly == true) {
			if (options.reportFilter && options.reportFilter != '[]') {
				// get fields on the fly submitted by user before
				var filters = JSON.parse(options.reportFilter);
				_.forEach(filters, function (e) {
					var match = _.filter(filterFieldsOnFly, function (x) { return x.fieldId == e.Field.fieldId });
					if (match.length > 0) {
						e.FieldId = e.Field.fieldId;
						e.Value1 = e.Value;
						filterFieldsOnFly.push(match[0]);
						self.FilterGroups()[0].AddFilter(e, true, self.isPrintPage());
					}
				});
			}

			addSavedFilters(report.Filters);
		}
		else {
			addSavedFilters(report.Filters);
		}

		self.setFlyFilters();

		_.forEach(report.Series, function (e) {
			self.AddSeries(e);
		});

		_.forEach(report.SelectedSorts, function (e) {
			self.addSortField(e.FieldId, e.Descending);
		});

		self.SaveReport(!filterOnFly && self.CanEdit());
		
		if (!reportSeries && self.AdditionalSeries().length > 0) {
			reportSeries = (_.map(self.AdditionalSeries(), function (e, i) {
				return e.Value();
			})).join(",");
		}

		if (self._skipPopulateReportRun) {
			return;
		}
		if (self.ReportMode() == "execute" || self.ReportMode() == "dashboard" || self.ReportMode() == "linked" || self.ReportMode() == 'design' || self.ReportMode() == 'subreport') {

			var linkedOverride = self._linkedRunOverride && self._linkedRunOverride.reportId == self.ReportID()
				? self._linkedRunOverride : null;

			if (self.ReportMode() == "linked" || linkedOverride) {

				var queryParams = Object.fromEntries((new URLSearchParams(window.location.search)).entries());
				var override = linkedOverride;

				return ajaxcall({
					url: options.runLinkReportUrl,
					data: {
						reportId: self.ReportID(),
						adminMode: self.adminMode(),
						filterId: override ? override.filterId : (queryParams.filterId || 0),
						filterValue: override ? override.filterValue : (queryParams.filterValue || '0')
					}
				}).done(function (linkedReport) {
					if (linkedReport.d) { linkedReport = linkedReport.d; }
					if (linkedReport.result) { linkedReport = linkedReport.result; }
					if (!override && queryParams.noparent == 'true') self.ReportMode('execute');

					return self.ExecuteReportQuery(linkedReport.ReportSql, linkedReport.ConnectKey, reportSeries);
				});
			}
			else {
				if (self.ReportMode() != "dashboard") {
					return self.ExecuteReportQuery(options.reportSql, options.reportConnect, reportSeries);
				}
			}
		}
	}
	self.RefreshReport = function () {
		self.LoadReport(self.ReportID(), true, '');
	};

	// === In-place linked report navigation ===
	self.linkedReportStack = ko.observableArray([]);
	self._linkedRunOverride = null;
	self.canGoBackToParent = ko.computed(function () {
		return self.linkedReportStack().length > 0 || self.ReportMode() == 'linked';
	});

	self.runLinkedReportInPlace = function (linkedReportId, filterId, filterValue) {
		if (!linkedReportId) return false;
		var wizardOpen = options.reportWizard && options.reportWizard.hasClass && options.reportWizard.hasClass('show');
		var inLivePreview = wizardOpen && (self.activeDesign() || (self._parentVM && self._parentVM.activeDesign && self._parentVM.activeDesign()));
		if (inLivePreview) {
			toastr.info("Linked report will not run in preview");
			return false;
		}
		// Push current state onto the stack so we can return
		self.linkedReportStack.push({
			reportId: self.ReportID(),
			reportMode: self.ReportMode(),
			override: self._linkedRunOverride
		});
		self._linkedRunOverride = { reportId: linkedReportId, filterId: filterId || 0, filterValue: filterValue || '0' };
		self.ReportMode('linked');
		self._suppressLinkedNavRun = true;
		self.LoadReport(linkedReportId, false, '').always(function () {
			setTimeout(function () { self._suppressLinkedNavRun = false; }, 1500);
		});
		return false;
	};

	self.backToParentReport = function () {
		if (self.linkedReportStack().length === 0) {
			// Came from a direct URL with linkedreport=true — fall back to history
			if (typeof history !== 'undefined' && history.length > 1) {
				history.back();
			}
			return;
		}
		var prev = self.linkedReportStack.pop();
		self._linkedRunOverride = prev.override || null;
		self.ReportMode(prev.reportMode || 'execute');
		self._suppressLinkedNavRun = true;
		// Skip PopulateReport's auto-execute since we'll call RunReport explicitly to
		// ensure the parent gets a fresh run and replaces the linked report's table data.
		self._skipPopulateReportRun = true;
		self.LoadReport(prev.reportId, false, '').done(function () {
			self._skipPopulateReportRun = false;
			// Now run the parent report fresh — RunReport rebuilds SQL from current state and executes.
			var wasSaveReport = self.SaveReport();
			self.SaveReport(false);
			var run = self.RunReport(false, true);
			if (run && run.always) run.always(function () { self.SaveReport(wasSaveReport); });
			else self.SaveReport(wasSaveReport);
		}).fail(function () {
			self._skipPopulateReportRun = false;
		}).always(function () {
			setTimeout(function () { self._suppressLinkedNavRun = false; }, 2000);
		});
	};

	self.PrepFields = function (report) {
		_.forEach(report.SelectedFields, function (e) {
			e = self.setupField(e);
		});

		self.SelectedFields(report.SelectedFields);
		self.applyUserMatrixLayout(report.UserSettings);
		self.lastPickedField(null);
	}

	// reportFilters: load the report's own filters, not the user's saved ones (for editing)
	self.LoadReport = function (reportId, filterOnFly, reportSeries, dontBlock, buildSql, reportFilters) {
		if (reportId != self.ReportID()) {
			self.currentSql('');
			self._queryRun++;
		}
		self.SelectedTable(null);
		self.isFormulaField(false);
		self.isFunctionField(false);
		var procLoad = null;
		var request = ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/LoadReport",
				model: JSON.stringify({
					reportId: reportId,
					adminMode: self.adminMode(),
					userIdForSchedule: self.userIdForSchedule,
					buildSql: buildSql === true,
					reportFilters: reportFilters === true
				})
			},
			noBlocking: dontBlock === true
		}).done(function (report) {
			self.clearTableSettings();
			if (report.d) { report = report.d; }
			if (report.result) { report = report.result; }
			self.usingUserFilters(typeof report.UsingUserFilters === 'boolean' ? report.UsingUserFilters : null); // null: older Api

			self.manageAccess.clientId(report.ClientId || '');
			self.manageAccess.setupList(self.manageAccess.users, report.UserId || '');
			self.manageAccess.setupList(self.manageAccess.userRoles, report.UserRoles || '');
			self.manageAccess.setupList(self.manageAccess.viewOnlyUsers, report.ViewOnlyUserId || '');
			self.manageAccess.setupList(self.manageAccess.viewOnlyUserRoles, report.ViewOnlyUserRoles || '');
			self.manageAccess.setupList(self.manageAccess.deleteOnlyUsers, report.DeleteOnlyUserId || '');
			self.manageAccess.setupList(self.manageAccess.deleteOnlyUserRoles, report.DeleteOnlyUserRoles || '');
			self.useStoredProc(report.UseStoredProc);
			self.ReportType(report.ReportType.indexOf('Map') == 0 ? 'Map' : report.ReportType);
			if (buildSql === true) options.reportSql = report.ReportSql;

			if (self.useStoredProc()) {
				function continueWithProc() {
					var proc = _.find(self.Procs(), { Id: report.StoredProcId });
					if (proc) {
						proc.SelectedFields = report.SelectedFields;
						proc.SelectedParameters = report.SelectedParameters;
						self.SelectedProc(proc);
						return self.PopulateReport(report, filterOnFly, reportSeries);
					}
				}
				if (self.Procs().length == 0) {
					procLoad = self.loadProcs().done(function () {
						continueWithProc();
					});
				} else {
					continueWithProc();
				}

			} else {
				self.PrepFields(report);
				return self.PopulateReport(report, filterOnFly, reportSeries);
			}
		});
		return request.then(function (report) {
			return procLoad ? procLoad.then(function () { return report; }) : report;
		});
	};
	
	self.showFolders = function (reports) {
		self.foldersShown = true;
		var onlyRootFolders = function (folders) {
			var map = {};
			_.each(folders, function (f) { map[f.Id] = f; });
			return _.filter(folders, function (f) { return !(f.ParentFolderId && map[f.ParentFolderId]); });
		};
		var foldersToDisplay = self.allFolders;
		if (!self.adminMode()) {
			if (!self.appSettings.showEmptyFolders) {
				var foldersInUse = _.uniqBy(reports, 'folderId').map(function (r) { return r.folderId });
				foldersToDisplay = _.filter(foldersToDisplay, function (folder) { return foldersInUse.includes(folder.Id) || folder.Id == 0 });
			}

			if (self.appSettings.noDefaultFolder) {
				foldersToDisplay = _.filter(foldersToDisplay, function (folder) { return folder.Id != 0 });
			}
			self.rootFolders(onlyRootFolders(foldersToDisplay));
			self.Folders(foldersToDisplay);
		} else {
			self.rootFolders(onlyRootFolders(self.allFolders));
			self.Folders(self.allFolders);
		}
		if (self.onlyFavorites()) {
			var favoriteFolderIds = _.uniq(
				_.map(reports, function (r) { return r.folderId; })
			);
			foldersToDisplay = _.filter(foldersToDisplay, function (folder) {
				return favoriteFolderIds.includes(folder.Id) || folder.Id == 0;
			});
			self.rootFolders(onlyRootFolders(foldersToDisplay));
		}
	};

	// Load saved reports
	self.LoadAllSavedReports = function (skipOpen) {

		ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetSavedReports",
				model: JSON.stringify({ adminMode: self.adminMode(), onlyFavorites:self.onlyFavorites(), applyClientInAdmin: self.appSettings.useClientIdInAdmin })
			}
		}).done(function (reports) {
			if (reports.d) { reports = reports.d; }
			if (reports.result) { reports = reports.result; }
			_.forEach(reports, function (e) {
				e.runMode = false;
				e.isSelected = ko.observable(false);
				e.isSubReportOnly = ko.observable(e.isSubReportOnly || false);
				e.showAdminOnly = ko.observable(e.showAdminOnly || false);
				e.isFavorite = ko.observable(e.isFavorite);
				e.openReport = function () {
					self.panels.openPanel('');
					// Opening a report from the list is a fresh start, so drop any linked navigation state.
					self._linkedRunOverride = null;
					self.linkedReportStack([]);
					if (!e.runMode && !e.canEdit && !self.appSettings.canCopyReport()) {
						options.reportWizard.modal('hide');
						toastr.error('No access to edit report');
						return;
					}
					if (self.ReportMode() != 'dashboard') {
						self.isDirty(false);
					}
					var saveReportFlag = self.SaveReport();
					// Load report
					return self.LoadReport(e.reportId, undefined, undefined, undefined, undefined, !e.runMode).done(function () {
						if (!self.CanEdit() && !self.appSettings.canCopyReport() && !e.runMode) {
							options.reportWizard.modal('hide');
							toastr.error('No access to edit report');
							return;
						}
						if (!e.runMode) {
							self.SaveReport(true);
							self.ReportMode("generate");
						}
						else {
							self.SaveReport(saveReportFlag);
							self.RunReport(false, true);
							e.runMode = false;
						}
					});
				};

				e.copyReport = function () {
					if (!e.canEdit && !self.appSettings.canCopyReport()) {
						options.reportWizard.modal('hide');
						toastr.error('No access to copy report');
						return;
					}
					e.openReport().done(function () {
						if (!self.CanEdit() && !self.appSettings.canCopyReport()) {
							options.reportWizard.modal('hide');
							toastr.error('No access to copy report');
							return;
						}
						self.ReportID(0);
						self.ReportName('Copy of ' + self.ReportName());
						self.CanEdit(true);
						self.SaveReport(true);

						_.forEach(self.manageAccess.users(), function (x) { x.selected(false); });
						_.forEach(self.manageAccess.viewOnlyUsers(), function (x) { x.selected(false); });
						_.forEach(self.manageAccess.deleteOnlyUsers(), function (x) { x.selected(false); });
						_.forEach(self.manageAccess.userRoles(), function (x) { x.selected(false); });
						_.forEach(self.manageAccess.viewOnlyUserRoles(), function (x) { x.selected(false); });
						_.forEach(self.manageAccess.deleteOnlyUserRoles(), function (x) { x.selected(false); });

						self.manageAccess.applyDefaultSettings();

						if (self.currentUserId) {
							var existing = _.find(self.manageAccess.users(), function (u) { return u.value() === self.currentUserId; });
							if (existing) {
								existing.selected(true);
							} else {
								self.manageAccess.users.push({
									selected: ko.observable(true),
									value: ko.observable(self.currentUserId),
									text: self.currentUserId,
									category: null
								});
							}
						}
					});
				};

				e.exportReport = function (format) {
					e.loadReportColumns().done(function (columns) {
						self.columnDetails([]);
						_.forEach(columns, function (e, i) {
							self.columnDetails.push(ko.toJS(e));
						});
						self.isExporting = true;
						self.ReportMode('export-' + format);
						e.runReport();
					})
				};

				e.runReport = function () {
					self.reportRan(false);
					self.SaveReport(false);
					self.executingReport = false;
					e.runMode = true;
					e.openReport();
				};
				e.editReportAi = function () {
					if (!e.canEdit) {
						toastr.error('No access to edit report');
						return;
					}
					self.isDirty(false);
					self.LoadReport(e.reportId, undefined, undefined, undefined, undefined, true).done(function () {
						self.SaveReport(true);
						self.editReportAi();
					});
				};
				e.loadReportColumns = function () {
					return ajaxcall({
						url: options.apiUrl,
						data: {
							method: "/ReportApi/LoadReportColumnDetails",
							model: JSON.stringify({
								reportId: e.reportId,
								adminMode: self.adminMode(),
								userIdForSchedule: self.userIdForSchedule
							})
						},
						noBlocking: true
					});
				}
				e.hasDrilldown = ["List", "Pivot", "Treemap"].indexOf(e.reportType) < 0;
				e.deleteReport = function () {
					var folderVisible = !e.folderId || !self.allFolders || _.some(self.allFolders, function (f) { return f.Id == e.folderId; });
					if (!self.adminMode() && (!e.canDelete || !folderVisible)) {
						toastr.error("You do not have access to Delete this Report");
						return;
					}
					bootbox.confirm("Are you sure you would like to Delete this Report?", function (r) {
						if (r) {
							ajaxcall({
								url: options.apiUrl,
								data: {
									method: "/ReportApi/DeleteReport",
									model: JSON.stringify({
										reportId: e.reportId,
										adminMode: self.adminMode()
									})
								}
							}).done(function () {
								self.SavedReports.remove(e);
								self.reportsInSearch.remove(e);
							});
						}
					});
				};				

				if (options.reportId > 0 && e.reportId == options.reportId && skipOpen !== true) {
					e.openReport();
					options.reportWizard.modal('show');
				}
			});
			self.showFolders(reports);
			self.SavedReports(reports);
			if (self.searchReports()) {
				_.forEach(self.reportsInSearch(), (searchItem, index) => {
					const updatedItem = _.find(reports, { reportId: searchItem.reportId });
					if (updatedItem) {
						self.reportsInSearch.splice(index, 1);
						self.reportsInSearch.splice(index, 0, updatedItem);
					}
				});
			}
		});
	};

	self.changeSort = function (sort) {
		self.pager.changeSort(sort);
		self.ExecuteReportQuery(self.currentSql(), self.currentConnectKey(), self.ReportSeries);
		return false;
	};
	self.sortReportHeaderColumn = function () {
		self.RunReport(false, true,false);
	};
	self.formatNumber = function (number, decPlaces) {
		if (decPlaces === null) decPlaces = 2;
		decPlaces = isNaN(decPlaces = Math.abs(decPlaces)) ? 2 : decPlaces;
		const parts = parseFloat(number).toFixed(decPlaces).split('.');
		parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
		return parts.join('.');
	}
	self.formatNumberShort = function(value) {
		if (value === null || value === undefined || isNaN(value)) return "";
		const absValue = Math.abs(value);

		if (absValue >= 1_000_000_000) {
			return (value / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + "B";
		} else if (absValue >= 1_000_000) {
			return (value / 1_000_000).toFixed(1).replace(/\.0$/, '') + "M";
		} else if (absValue >= 1_000) {
			return (value / 1_000).toFixed(1).replace(/\.0$/, '') + "k";
		} else {
			return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
		}
	}
	self.safeParseDate = function (val, formatHint) {
		if (!val) return null;
		var s = val.toString().trim();

		// ISO format: "2026-08-10" or "2026-08-10T14:30:00"
		var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/);
		if (iso) return new Date(parseInt(iso[1]), parseInt(iso[2]) - 1, parseInt(iso[3]), parseInt(iso[4] || 0), parseInt(iso[5] || 0), parseInt(iso[6] || 0));

		// Ambiguous slash/dot format
		var parts = s.match(/^(\d{1,2})[\/\.\-](\d{1,2})[\/\.\-](\d{2,4})/);
		if (parts) {
			var a = parseInt(parts[1]), b = parseInt(parts[2]), c = parseInt(parts[3]);
			if (c < 100) c += 2000;
			if (a > 12) {
				return new Date(c, b - 1, a);
			} else if (b > 12) {
				return new Date(c, a - 1, b);
			}
			var dayFirst = false;
			if (formatHint) {
				var dIdx = formatHint.search(/d/i);
				var mIdx = formatHint.indexOf('M');
				if (dIdx >= 0 && mIdx >= 0) dayFirst = dIdx < mIdx;
			} else {
				try {
					var lang = (navigator && navigator.language || '').toLowerCase();
					dayFirst = lang && !lang.startsWith('en-us');
				} catch (e) { /* ignore */ }
			}
			return dayFirst ? new Date(c, b - 1, a) : new Date(c, a - 1, b);
		}

		var d = new Date(s);
		return isNaN(d.getTime()) ? null : d;
	};

	self.formatDate = function(dateOrValue, format) {
		var date = (dateOrValue instanceof Date) ? dateOrValue : self.safeParseDate(dateOrValue, format);
		if (!date) return dateOrValue;

		const pad = (n) => n < 10 ? '0' + n : n;
		const monthNamesShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
		const monthNamesFull = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
		const dayNamesShort = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
		const dayNamesFull = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

		let day = date.getDate(),
			month = date.getMonth(),
			year = date.getFullYear(),
			hours = date.getHours(),
			minutes = date.getMinutes(),
			seconds = date.getSeconds();

		var h12 = hours % 12 || 12;
		var ampm = hours < 12 ? 'AM' : 'PM';

		var hasTime = /[Hh]/.test(format);

		var result = format;
		result = result.replace('yyyy', '\x01').replace('yy', '\x02');
		result = result.replace('MMMM', '\x03').replace('MMM', '\x04').replace('MM', '\x05');
		result = result.replace('dddd', '\x06').replace('ddd', '\x07').replace('dd', '\x08');
		if (hasTime) {
			result = result.replace('HH', '\x09').replace('hh', '\x0B').replace('H', '\x0C').replace('h', '\x0D');
			result = result.replace('mm', '\x0E'); // minutes when time is present
			result = result.replace('ss', '\x0F');
			result = result.replace('tt', '\x10').replace('t', '\x11');
		} else {
			result = result.replace('mm', '\x05');
		}
		result = result.replace('M', '\x12').replace('d', '\x13');

		result = result.replace('\x01', year.toString());
		result = result.replace('\x02', year.toString().slice(-2));
		result = result.replace('\x03', monthNamesFull[month]);
		result = result.replace('\x04', monthNamesShort[month]);
		result = result.replace(/\x05/g, pad(month + 1));
		result = result.replace('\x06', dayNamesFull[date.getDay()]);
		result = result.replace('\x07', dayNamesShort[date.getDay()]);
		result = result.replace('\x08', pad(day));
		if (hasTime) {
			result = result.replace('\x09', pad(hours));
			result = result.replace('\x0B', pad(h12));
			result = result.replace('\x0C', hours.toString());
			result = result.replace('\x0D', h12.toString());
			result = result.replace('\x0E', pad(minutes));
			result = result.replace('\x0F', pad(seconds));
			result = result.replace('\x10', ampm);
			result = result.replace('\x11', ampm.charAt(0));
		}
		result = result.replace('\x12', (month + 1).toString());
		result = result.replace('\x13', day.toString());

		return result;
	}

	// ui-validation
	self.isInputValid = function (ctl) {
		// first check for custom validation
		if ($(ctl).attr("data-notempty") != null) {
			if ($(ctl).children("option").length == 0)
				return false;
		}

		// next try html5 validation if availble
		if (ctl.validity) {
			return ctl.validity.valid;
		}

		// finally just check for required attr
		if ($(ctl).attr("required") != null && $(ctl).val() == "")
			return false;

		return true;
	};
	function parseDate(dateString, format) {
		const formatParts = format.split(/[-/\.]/); // Split the format into parts using dot, hyphen, or slash
		const dateParts = dateString.split(/[-/\.]/); // Split the date string into parts
		let day, month, year;
		formatParts.forEach((part, index) => {
			if (part.toLowerCase().includes('d')) {
				day = parseInt(dateParts[index], 10);
			} else if (part.toLowerCase().includes('m')) {
				month = parseInt(dateParts[index], 10) - 1; // Months are 0-based in JavaScript
			} else if (part.toLowerCase().includes('y')) {
				year = parseInt(dateParts[index], 10);
				if (year < 100) { // If it's a 2-digit year, convert to 4-digit year
					year += 2000; // Assumes years are in the 2000s, adjust as needed
				}
			}
		});
		if (day && month !== undefined && year) {
			return new Date(year, month, day);
		} else {
			return null;
		}
	}

	self.validateFieldOptions = function () {
		if (options.fieldOptionsModal == null) return;
		var curInputs = options.fieldOptionsModal.find("input[required], select[required]"),
			isValid = true;

		$(".needs-validation").removeClass("was-validated");
		for (var i = 0; i < curInputs.length; i++) {
			$(curInputs[i]).removeClass("is-invalid");
			if (!self.isInputValid(curInputs[i])) {
				isValid = false;
				$(".needs-validation").addClass("was-validated");
				$(curInputs[i]).addClass("is-invalid");
			}
		}

		return isValid;
	};

	self.validateReport = function (validateCustomOnly) {
		if (options.reportWizard == null) return;
		var containerSelector; var isValid = true; var firstInvalid = null

		if (self.activeDesign() && validateCustomOnly !== true) {
			containerSelector = $(".live-preview-designer"); // design mode
		} else {
			containerSelector = options.reportWizard; // modal wizard
		}

		var selector;
		if (validateCustomOnly === true) {
			selector = ".custom-field-design.open input, .custom-field-design.open select";
		} else if (!self.activeDesign()) {
			selector = "input:visible, select:visible";
		} else {
			selector = "input, select";
		}

		var curInputs = containerSelector.find(selector);
		if (validateCustomOnly !== true) {
			curInputs = curInputs.add(containerSelector.find('.dr-filter-editor').find('input, select'));
		}

		if (!self.isModalOpen() && !self.activeDesign()) {
			curInputs = $("#filter-panel-" + self.ReportID()).find("input, select");
		}

		$(".needs-validation").removeClass("was-validated");
		for (var i = 0; i < curInputs.length; i++) {
			$(curInputs[i]).removeClass("is-invalid");
			if (!self.isInputValid(curInputs[i])) {
				isValid = false;
				$(".needs-validation").addClass("was-validated");
				$(curInputs[i]).addClass("is-invalid");
				var filterRow = $(curInputs[i]).closest('.dr-filter-row');
				if (filterRow.length) {
					var filterData = ko.dataFor(filterRow[0]);
					if (filterData && filterData.editing) filterData.editing(true);
				}
				var flyRow = $(curInputs[i]).closest('.dr-fly-row');
				if (flyRow.length) {
					var flyData = ko.dataFor(flyRow[0]);
					if (flyData && flyData.flyEditing) flyData.flyEditing(true);
				}
				if (!firstInvalid) firstInvalid = curInputs[i];
			}
		}

		var filteredInputs = Array.from(curInputs).filter(input =>
			input.classList.contains('from-date') || input.classList.contains('to-date')
		);
		var pairs = [];
		var fromDate = null;
		filteredInputs.forEach(input => {
			if (input.classList.contains('from-date')) {
				fromDate = input; // Store the from-date element
			} else if (input.classList.contains('to-date') && fromDate) {
				pairs.push([fromDate, input]); // Pair from-date with to-date
				fromDate = null; // Reset after pairing
			}
		});
		pairs.forEach(([fromInput, toInput]) => {
			const fromContext = ko.contextFor(fromInput);
			const toContext = ko.contextFor(toInput);
			if (fromContext && toContext) {
				var configuredDefault = fromContext.$root.appSettings && fromContext.$root.appSettings.defaultDateFormat;
				var defaultFormat = (configuredDefault && fromContext.$root.dateFormatMappings[configuredDefault]) || "mm/dd/yyyy";
				var fromDateFormat = fromContext.$root.dateFormatMappings[fromContext.$data.dateFormat()] || defaultFormat;
				var toDateFormat = toContext.$root.dateFormatMappings[toContext.$data.dateFormat()] || defaultFormat;
				var fromDateValue = fromInput.value;
				var toDateValue = toInput.value;
				var fromDateParsed = fromDateValue ? parseDate(fromDateValue, fromDateFormat) : null;
				var toDateParsed = toDateValue ? parseDate(toDateValue, toDateFormat) : null;
				if (fromDateParsed && toDateParsed) {
					if (toDateParsed < fromDateParsed) {
						isValid = false;
						toastr.error("The 'To' date cannot be earlier than the 'From' date.");
						toInput.classList.add("is-invalid");
						if (!firstInvalid) firstInvalid = toInput;
					} else {
						toInput.classList.remove("is-invalid");
					}
				}
			}
		});
		var folderId = self.FolderID() || (self.SelectedFolder()?.Id ?? 0);
		var folderReports = _.filter(self.SavedReports(), function (e) {
			return e.folderId == folderId;
		});
		_.forEach(folderReports, function (e) {
			if (e.reportName == self.ReportName() && e.reportId != self.ReportID()) {
				isValid = false;
				toastr.error("Report name is already in use, please choose a different name");
			}
		});

		// Scroll to first invalid input if any
		if (!isValid && firstInvalid) {
			if (self.activeDesign && self.activeDesign()) {
				// Expand the collapsed designer panel containing the invalid input
				var designerPanel = $(firstInvalid).closest('.designer-panel');
				if (designerPanel.length) {
					var cardBody = designerPanel.find('.card-body');
					if (cardBody.is(':hidden')) {
						// Find the panel ID from the card-header's click binding and toggle it
						var header = designerPanel.find('.card-header');
						if (header.length) header.click();
					}
				}
			}

			setTimeout(function () {
				firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
				firstInvalid.focus();
			}, 200);
		}

		return isValid;
	};


	self.loadProcs = function () {
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetProcedures",
				model: JSON.stringify({
					adminMode: self.adminMode()
				})
			}
		}).done(function (procs) {
			if (procs.d) { procs = procs.d; }
			if (procs.result) { procs = procs.result; }
			self.Procs(procs);
		});
	};

	self.Tables.subscribe(function (tables) {
		if (!tables) return;
		const categorizedTables = [];
		tables.forEach(function (table) {
			table.isEnabled = ko.observable(true);
			table.selectTable = function (data) {
				if (table.isEnabled()) {
					self.SelectedTable(self.SelectedTable() == data ? null : data)
				}
			}
			if (table.tableCategories && table.tableCategories.length > 0) {
				table.tableCategories.forEach(function (category) {
					let categoryGroup = categorizedTables.find(function (cat) {
						return cat.categoryId === category.CategoryId;
					});
					if (!categoryGroup) {
						categoryGroup = {
							isExpanded: ko.observable(false),
							categoryId: category.CategoryId,
							categoryName: category.Name,
							tables: []
						};
						categorizedTables.push(categoryGroup);
					} else {
						categoryGroup.isExpanded = ko.observable(false);
					}
					categoryGroup.tables.push(table);
				});
			} else {
				let withoutCategoryGroup = categorizedTables.find(function (cat) {
					return cat.categoryId === 'without_category';
				});
				if (!withoutCategoryGroup) {
					withoutCategoryGroup = {
						isExpanded: ko.observable(true),
						categoryId: 'without_category',
						categoryName: '   ',
						tables: []
					};
					categorizedTables.push(withoutCategoryGroup);
				}
				withoutCategoryGroup.tables.push(table);
			}
		});
		categorizedTables.sort((a, b) => {
			if (a.categoryName === '   ') return 1;
			if (b.categoryName === '   ') return -1;
			return a.categoryName.localeCompare(b.categoryName);
		});
		self.CategorizedTables(categorizedTables);
	});

	self.loadTables = function () {
		// Load tables
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetTables",
				model: JSON.stringify({
					adminMode: self.adminMode(),
					includeColumns: true
				})
			}
		}).done(function (tables) {
			if (tables.d) { tables = tables.d; }
			if (tables.result) { tables = tables.result; }

			tables = _.sortBy(tables, function (x) { return x.tableName });
			self.Tables(tables);
			
		});
	};

	self.inInit = false;
	self.init = function (folderId, noAccount, reportId) {
		if (noAccount) {
			$("#noaccountModal").modal('show');
			return;
		}

		self.inInit = true;
		var adminMode = false;
		if (localStorage.length > 0) adminMode = localStorage.getItem('reportAdminMode');

		if (adminMode === 'true' && self.allowAdmin()) {
			self.adminMode(true);
		}

		self.loadTables();
		self.loadProcs();
		self.initChartTooltips();
		self.loadAppSettings().done(function () {
			if (self.ReportMode() != "dashboard") {
				self.loadFolders().done(function () {
					self.LoadAllSavedReports(reportId > 0);
					if (reportId > 0) {
						self.ReportMode('linked');
						self.LoadReport(reportId, true);
					}
					self.inInit = false;
				});
			} else {
				self.inInit = false;
			}
		});
		
	};

	self.loadAppSettings = function () {
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetAccountSettings",
				model: "{}"
			}
		}).done(function (x) {
			if (x.d) { x = x.d; }
			if (x.result) { x = x.result; }
			x = x || {
				allowUsersToCreateReports: true,
				allowUsersToManageFolders: true
			};
			self._cansavereports = x.allowUsersToCreateReports !== false;
			self.CanSaveReports(self.adminMode() ? true : self._cansavereports);
			self.CanManageFolders(x.allowUsersToManageFolders !== false ? true : false);
			self.appSettings.useClientIdInAdmin = x.useClientIdInAdmin;
			self.appSettings.allowUsersToCreateDashboards = x.allowUsersToCreateDashboards;
			self.clientIdLabelText(x.clientIdLabel || 'Client Id');
			// Normalize entries (plain ids or { id, text }) for the client id dropdown.
			var _clients = (options.userSettings && Array.isArray(options.userSettings.clientIds)) ? options.userSettings.clientIds : [];
			self.clientIdOptions(_.map(_clients, function (c) {
				return (c && typeof c === 'object') ? { id: c.id || c.Id || '', text: c.text || c.Text || c.id || c.Id || '' } : { id: c, text: c };
			}));
			if (options.userSettings && options.userSettings.clientIdLabel) self.clientIdLabelText(options.userSettings.clientIdLabel);
			self.appSettings.useSqlBuilderInAdminMode = x.useSqlBuilderInAdminMode;
			self.appSettings.useSqlCustomField(x.useSqlCustomField);
			self.appSettings.noFolders = x.noFolders;
			self.appSettings.noDefaultFolder = x.noDefaultFolder;
			self.appSettings.showEmptyFolders = x.showEmptyFolders;
			self.appSettings.useAltPdf(x.useAltPdf);
			self.appSettings.altPdfRowLimit = x.altPdfRowLimit;
			self.appSettings.exportRowLimit = parseInt(x.exportRowLimit) || 0;
			self.appSettings.exportRowLimitMode = x.exportRowLimitMode === 'block' ? 'block' : 'warn';
			self.appSettings.useAltPivot = x.useAltPivot === true;
			self.appSettings.dontXmlExport = x.dontXmlExport;
			self.appSettings.dontWordExport = x.dontWordExport;
			self.appSettings.usePromptBuilder(x.usePromptBuilder !== false ? true : false);
			self.appSettings.showPageSize = x.showPageSize;
			self.appSettings.showImportExport(x.showImportExport);
			self.appSettings.canCopyReport(x.canCopyReport);
			self.appSettings.useFunctions(x.useFunctions);
			self.appSettings.showScheduling(x.showScheduling);
			self.appSettings.showDesignerHints(x.showDesignerHints !== false);
			self.appSettings.defaultDateFormat = x.defaultDateFormat || 'United States';
			self.appSettings.aiProvider(x.aiProvider || '');
			self.appSettings.aiEnabled(x.aiEnabled === true || (x.aiProvider && x.aiProvider !== ''));
			if (typeof window !== 'undefined') {
				window._defaultDateFormat = (self.dateFormatMappings && self.dateFormatMappings[self.appSettings.defaultDateFormat]) || null;
			}
		});
	}

	self.allowTableResize = function () {
		var thItem;
		var startOffset;

		Array.prototype.forEach.call(
			document.querySelectorAll(".report-inner table th"),
			function (th) {
				th.style.position = 'relative';

				var grip = document.createElement('div');
				grip.innerHTML = "&nbsp;";
				grip.style.top = 0;
				grip.style.right = 0;
				grip.style.bottom = 0;
				grip.style.width = '5px';
				grip.style.position = 'absolute';
				grip.style.cursor = 'col-resize';
				grip.addEventListener('mousedown', function (e) {
					thItem = th;
					startOffset = th.offsetWidth - e.pageX;
				});

				th.appendChild(grip);
			});

		document.addEventListener('mousemove', function (e) {
			if (thItem) {
				thItem.style.width = startOffset + e.pageX + 'px';
			}
		});

		document.addEventListener('mouseup', function () {
			if (thItem && thItem.id && thItem.style) {
				if (thItem.id.includes('pivot--')) {
					var col = _.find(self.ReportColumns(), function (column) {
						return column.fieldName.toString().toLowerCase() === thItem.id.replace('pivot--', '').toLowerCase();
					});
					if (col) {
						col.fieldWidth(thItem.style.width);
					}
				}
				else {
					var col = _.find(self.SelectedFields(), { fieldId: parseInt(thItem.id) });
					if (col) {
						col.fieldWidth(thItem.style.width);
					}
					ajaxcall({
						url: options.apiUrl,
						noBlocking: true,
						data: {
							method: '/ReportApi/UpdateReportColumnWidth',
							model: JSON.stringify({
								width: thItem.style.width,
								fieldId: parseInt(thItem.id),
								reportId: parseInt(self.ReportID())
							})
						}
					});
				}
			}
			thItem = undefined;
		});
	}

	self.downloadExport = function (url, data, ext, reportName) {
		var limit = parseInt(self.appSettings && self.appSettings.exportRowLimit) || 0;
		var total = self.pager.totalRecords() || 0;
		if (limit > 0 && total > limit && !self.isPrintPage()) {
			self.isExporting = false;
			self.showExportLimitDialog(total, limit, ext, function () { self.sendExport(url, data, ext, reportName); });
			return;
		}
		self.sendExport(url, data, ext, reportName);
	}

	self.canScheduleFromExport = function () {
		return self.ReportID() > 0 && !ko.unwrap(self.appSettings.showScheduling) && $('#report-schedule').length > 0;
	}

	self.scheduleExportOnce = function (ext) {
		var sb = self.scheduleBuilder;
		sb.clear();
		sb.hasSchedule(true);
		sb.scheduleId(0);
		sb.filters(self.getCurrentScheduleFilters());
		presetScheduleOnce(sb, ext);

		var dialog = bootbox.dialog({
			title: '<i class="fa fa-hourglass me-2"></i> Schedule Report',
			size: 'large',
			animate: false,
			centerVertical: true,
			className: 'dr-export-dialog',
			message: '<h6 class="mb-3"></h6><div class="dr-export-schedule"></div>',
			buttons: {
				cancel: { label: 'Cancel', className: 'btn-secondary' },
				save: {
					label: 'Save Schedule', className: 'btn-primary', callback: function () {
						var scheduleData = sb.toJs();
						if (!scheduleData) { toastr.error('Turn on "Set Schedule to send by Email" to save'); return false; }
						if (!self.isScheduleFormValid(dialog, scheduleData)) return false;
						ajaxcall({
							url: options.apiUrl.replace('CallReportApi', 'CallPostReportApi'),
							type: 'POST',
							data: JSON.stringify({
								method: "/ReportApi/SaveReportSchedule",
								model: JSON.stringify({
									adminMode: self.adminMode(),
									reportId: self.ReportID(),
									scheduleData: JSON.stringify(self.cleanScheduleForSave(scheduleData))
								})
							})
						}).done(function () {
							toastr.success('Scheduled. The report will be emailed when it runs.');
							dialog.modal('hide');
						}).fail(function () { toastr.error('Failed to save schedule'); });
						return false;
					}
				}
			}
		});
		dialog.find('h6').first().text(self.ReportName());
		dialog.find('.dr-export-schedule').attr('data-bind', "template: { name: 'report-schedule', data: $data }");
		var body = dialog.find('.bootbox-body')[0];
		ko.applyBindings(self, body);
		dialog.on('hide.bs.modal', function () { ko.cleanNode(body); });
	}

	self.showExportLimitDialog = function (total, limit, ext, exportAnyway) {
		var block = self.appSettings.exportRowLimitMode === 'block';
		var canSchedule = self.canScheduleFromExport();
		var message = '<p>This report has <b>' + total.toLocaleString() + '</b> rows, which is over the export limit of <b>' + limit.toLocaleString() + '</b>.</p>'
			+ '<p>Large exports can slow down the database for everyone, so please schedule this report to run once and it will be emailed to you.</p>'
			+ (canSchedule ? '' : '<p class="text-muted small mb-0">' + (self.ReportID() > 0 ? 'Scheduling is turned off in Setup, so this report cannot be scheduled.' : 'Save the report first so it can be scheduled.') + '</p>');
		var buttons = {};
		if (!block) buttons.anyway = { label: 'Export Anyway', className: 'btn-outline-secondary', callback: function () { exportAnyway(); } };
		buttons.cancel = { label: canSchedule ? 'Cancel' : 'OK', className: canSchedule ? 'btn-secondary' : 'btn-primary' };
		if (canSchedule) buttons.schedule = { label: '<i class="fa fa-clock-o"></i> Schedule Once', className: 'btn-primary', callback: function () { self.scheduleExportOnce(ext); } };
		bootbox.dialog({ title: 'Large Export', message: message, buttons: buttons, animate: false, centerVertical: true, className: 'dr-export-dialog' });
	}

	self.sendExport = function (url, data, ext, reportName) {
		ajaxcall({
			type: 'POST',
			url: (options.runExportUrl || '/DotNetReport/') + url,
			xhrFields: {
				responseType: 'blob'
			},
			contentType: "application/x-www-form-urlencoded; charset=UTF-8",
			data: data,
			progressBarMessage: 'Exporting...',
			useProgressBar: true,
			success: function (data) {
				var a = document.createElement('a');
				var url = window.URL.createObjectURL(data);
				a.href = url;
				a.download = reportName ? reportName + '.' + ext : self.ReportName() + '.' + ext;
				document.body.append(a);
				a.click();
				a.remove();
				window.URL.revokeObjectURL(url);
				if ($.unblockUI) {
					$.unblockUI();
				}
				this.hideProgress();
				self.isExporting = false;
			},
			error: function () {
				if ($.unblockUI) {
					$.unblockUI();
				}
				toastr.error("Error downloading file");
				this.hideProgress();
				self.isExporting = false;
			}
		});
	}

	self.printReportPage = function () {
		var reportTitle = self.ReportName ? self.ReportName() : "Dotnet Report";

		var iframe = document.createElement('iframe');
		iframe.style.position = "fixed";
		iframe.style.right = "0";
		iframe.style.bottom = "0";
		iframe.style.width = "0";
		iframe.style.height = "0";
		iframe.style.border = "0";
		document.body.appendChild(iframe);

		var styles = _.map(document.querySelectorAll('link[rel="stylesheet"]'), function (l) {
			return '<link href="' + l.href + '" rel="stylesheet" />';
		}).join('');

		var reportInner = document.querySelector('.report-inner');
		var reportCopy = reportInner.cloneNode(true);
		var canvases = reportInner.querySelectorAll('canvas');
		_.forEach(reportCopy.querySelectorAll('canvas'), function (c, i) {
			var img = document.createElement('img');
			img.src = canvases[i].toDataURL('image/png');
			img.style.cssText = 'display: block; width: ' + canvases[i].offsetWidth + 'px; max-width: 100%; height: auto;';
			var wrapper = c.parentNode;
			wrapper.replaceChild(img, c);
			wrapper.style.width = 'auto';
			wrapper.style.height = 'auto';
			if (wrapper.parentNode) { wrapper.parentNode.style.height = 'auto'; wrapper.parentNode.style.maxWidth = '100%'; wrapper.parentNode.style.minHeight = '0'; }
		});

		var doc = iframe.contentWindow.document;
		doc.open();
		doc.write(
			'<html><head>' +
			'<title>' + reportTitle + '</title>' +
			styles +
			'<style>a[href]:after {content: none !important;} @media print { body * { visibility: visible !important; } }' +
			' * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }' +
			' .dr-title-hide, .chart-settings-btn, .dr-header-edit, .dr-band-edit, th .dropdown, .dropdown-menu, td > a > .fa-plus, td > a > .fa-minus { display: none !important; }' +
			// matrix: no field panel or sort/expand controls, and the whole table instead of the scroll box
			' .dr-matrix-toolbar, .dr-matrix-panel, .dr-matrix-sortable .fa, .dr-matrix-rowhead > a { display: none !important; }' +
			' .dr-matrix-scroll { max-height: none !important; overflow: visible !important; } .dr-matrix-table thead, .dr-matrix-table .dr-matrix-rowhead { position: static !important; }</style>' +
			'</head><body>' +
			reportCopy.outerHTML +
			'</body></html>'
		);
		doc.close();

		var printed = false;
		var doPrint = function () {
			if (printed) return;
			printed = true;
			iframe.contentWindow.focus();
			iframe.contentWindow.print();
			document.body.removeChild(iframe); // clean up
		};
		var links = doc.querySelectorAll('link[rel="stylesheet"]');
		var pending = links.length;
		_.forEach(links, function (link) {
			if (link.sheet) { pending--; return; }
			link.onload = link.onerror = function () { if (--pending <= 0) setTimeout(doPrint, 100); };
		});
		if (pending <= 0) setTimeout(doPrint, 250);
		setTimeout(doPrint, 5000);
	};

	self.getExportJson = function (pageSize, pageOrientation, expand) {
		var reportData = self.BuildReportData();
		reportData.DrillDownRowUsePlaceholders = true;
		var pivotData = self.preparePivotData();
		var headerHtml = '';
		if (self.HideReportHeader()) {
			headerHtml = '';
		} else if (self.UseCustomReportHeader()) {
			headerHtml = self.customReportHeaderHtml() || '';
		} else if (self.useReportHeader() && self.headerDesigner) {
			headerHtml = self.headerDesigner.headerHtml() || '';
		}
		var footerHtml = (!self.HideReportFooter() && self.useReportFooter() && self.footerDesigner) ? (self.footerDesigner.footerHtml() || '') : '';
		var headerEveryPage = self.headerDesigner && self.headerDesigner.IncludeOnEveryPage ? self.headerDesigner.IncludeOnEveryPage() : false;
		var footerEveryPage = self.footerDesigner && self.footerDesigner.IncludeOnEveryPage ? self.footerDesigner.IncludeOnEveryPage() : false;
		var hasOnlyAndGroupInDetail = _.find(self.SelectedFields(), function (x) { return x.selectedAggregate() == 'Only in Detail' || x.selectedAggregate() == 'Group in Detail' }) != null;
		var onlyAndGroupInDetailColumnDetails = _.filter(self.SelectedFields(), function (x) { return x.selectedAggregate() === 'Only in Detail' || x.selectedAggregate() == 'Group in Detail'; });
		return {
			adminMode: self.adminMode(),
			reportSql: self.currentSql(),
			connectKey: self.currentConnectKey(),
			reportName: self.ReportName(),
			reportDescription: typeof self.ReportDescription === 'function' ? (self.ReportDescription() || '') : '',
			allExpanded: expand === true ? true : false,
			expandSqls: JSON.stringify(reportData),
			chartData: self.ChartData() || '',
			columnDetails: self.getColumnDetails(),
			includeSubTotal: self.IncludeSubTotal(),
			includeColumnTotal: self.IncludeColumnTotal(),
			subTotalPerGroup: self.subTotalPerGroup(),
			pivot: self.ReportType() == 'Pivot',
			pivotColumn: pivotData.pivotColumn,
			pivotFunction: pivotData.pivotFunction,
			pageSize: pageSize,
			pageOrientation: pageOrientation,
			filterDetailsText: self.ShowFilterDetails() ? self.buildFilterDetailsPlainText(self.FilterGroups(), false) : '',
			onlyAndGroupInColumnDetail: hasOnlyAndGroupInDetail ? JSON.stringify(onlyAndGroupInDetailColumnDetails) : null,
			headerHtml: encodeURIComponent(headerHtml),
			footerHtml: encodeURIComponent(footerHtml),
			headerEveryPage: headerEveryPage,
			footerEveryPage: footerEveryPage,
			currentUserName: self.currentUserName || self.currentUserId || '',
			currentUserRoles: self.currentUserRole || '',
			defaultDateFormat: (self.appSettings && self.appSettings.defaultDateFormat) || 'United States',
			reportType: self.ReportType(),
			outerGroupLayout: self.outerGroupLayout(),
			outerGroupPageBreak: self.outerGroupPageBreak(),
			outerGroupBandStyles: JSON.stringify(ko.toJS(self.outerGroupBandStyles())),
			headerStyle: self.getWordTableStyleJson(),
			groupHeadingStyle: JSON.stringify(ko.toJS(self.groupHeadingStyle))
		};
	}

	// Matrix exports: Standard keeps collapsed rows and sort, Expanded (expandAll) opens every level
	self.exportMatrix = function (format, expandAll, pageSize, pageOrientation) {
		var model = self.getMatrixExportModel(expandAll === true);
		if (!model) { toastr.error('Run the report before exporting.'); return; }
		var headerHtml = '';
		if (!self.HideReportHeader()) {
			if (self.UseCustomReportHeader()) headerHtml = self.customReportHeaderHtml() || '';
			else if (self.useReportHeader() && self.headerDesigner) headerHtml = self.headerDesigner.headerHtml() || '';
		}
		var footerHtml = (!self.HideReportFooter() && self.useReportFooter() && self.footerDesigner) ? (self.footerDesigner.footerHtml() || '') : '';
		self.downloadExport('DownloadMatrix', {
			format: format,
			matrixModel: JSON.stringify(model),
			reportName: self.ReportName(),
			reportDescription: typeof self.ReportDescription === 'function' ? (self.ReportDescription() || '') : '',
			hideReportName: self.HideReportName(),
			filterDetailsText: self.ShowFilterDetails() ? self.buildFilterDetailsPlainText(self.FilterGroups(), false) : '',
			pageSize: pageSize || '',
			pageOrientation: pageOrientation || '',
			headerHtml: encodeURIComponent(headerHtml),
			footerHtml: encodeURIComponent(footerHtml),
			headerEveryPage: self.headerDesigner && self.headerDesigner.IncludeOnEveryPage ? self.headerDesigner.IncludeOnEveryPage() : false,
			footerEveryPage: self.footerDesigner && self.footerDesigner.IncludeOnEveryPage ? self.footerDesigner.IncludeOnEveryPage() : false,
			currentUserName: self.currentUserName || self.currentUserId || '',
			currentUserRoles: self.currentUserRole || ''
		}, format);
	};
	self.downloadPdfAlt = function (pageSize, pageOrientation, expand) {
		if (self.isMatrix()) return self.exportMatrix('pdf', expand === true, pageSize, pageOrientation);
		// custom html always goes through Chromium, like matrix, without it it's only a table
		if (self.ReportType() == 'Html') return self.downloadPdf(false, pageSize, pageOrientation);
		var data = self.getExportJson(pageSize, pageOrientation, expand);
		self.downloadExport("DownloadPdfAlt", data, 'pdf');
	}
	self.downloadPdfAltWithDrilldown = function (pageSize, pageOrientation) {
		self.downloadPdfAlt(pageSize, pageOrientation, true);
	}

	self.downloadPdf = function (debug, pageSize, pageOrientation) {
		if (self.isMatrix()) return self.exportMatrix('pdf', false, pageSize, pageOrientation);
		// over this many rows the PDF skips Chromium, set in Setup and capped at 1000
		var altPdfRowLimit = Math.min(1000, parseInt(self.appSettings && self.appSettings.altPdfRowLimit) || 100);
		if (self.pager.totalRecords() > altPdfRowLimit && self.subReports().length == 0 && self.ReportType() != 'Html') {
			self.downloadPdfAlt(pageSize, pageOrientation, self.allExpanded());
			return;
		}

		var reportData = self.BuildReportData();
		reportData.DrillDownRowUsePlaceholders = true;
		var pivotData = self.preparePivotData();
		self.downloadExport("DownloadPdf", {
			reportId: self.ReportID(),
			reportSql: self.currentSql(),
			connectKey: self.currentConnectKey(),
			reportName: self.ReportName(),
			expandAll: self.allExpanded(),
			printUrl: options.printReportUrl,
			clientId: self.clientid || '',
			userId: self.currentUserId || '',
			userRoles: self.currentUserRole || '',
			dataFilters: JSON.stringify(options.dataFilters),
			expandSqls: JSON.stringify(reportData),
			pivotColumn: pivotData.pivotColumn,
			pivotFunction: pivotData.pivotFunction,
			debug: debug === true ? true : false,
			pageSize: pageSize,
			pageOrientation: pageOrientation,
			includeSubTotal: self.IncludeSubTotal(),
			includeColumnTotal: self.IncludeColumnTotal(),
			adminMode: self.adminMode(),
			isSubreport: self.subReports().length > 0,
			pageNumber: self.pager.currentPage(),
            currentPageSize: self.pager.pageSize(),
			defaultDateFormat: (self.appSettings && self.appSettings.defaultDateFormat) || 'United States'
		}, 'pdf');
	}
	self.PdfPage = new PdfPageViewModel(self.appSettings, self.downloadPdf, self.downloadPdfAlt);
	self.runExcelDownload = function (expand, hasSubreports) {
		// matrix: always every level, Excel's own grouping does the collapsing
		if (self.isMatrix()) return self.exportMatrix('xlsx', true);
		var hasOnlyAndGroupInDetail = _.find(self.SelectedFields(), function (x) { return x.selectedAggregate() == 'Only in Detail' || x.selectedAggregate() == 'Group in Detail'}) != null;
		var onlyAndGroupInDetailColumnDetails = _.filter(self.SelectedFields(), function (x) { return x.selectedAggregate() === 'Only in Detail' || x.selectedAggregate() == 'Group in Detail'; });
		var reportData = self.BuildReportData();
		reportData.DrillDownRowUsePlaceholders = true;
		var pivotData = self.preparePivotData();
		self.downloadExport("DownloadExcel", {
			adminMode: self.adminMode(),
			reportSql: self.currentSql(),
			connectKey: self.currentConnectKey(),
			reportName: self.ReportName(),
			allExpanded: expand === true ? true : false,
			hasSubreports: hasSubreports === true ? true : false,
			expandSqls: JSON.stringify(reportData),
			chartData: self.ChartData() || '',
			columnDetails: self.getColumnDetails(),
			includeSubTotal: self.IncludeSubTotal(),
			includeColumnTotal: self.IncludeColumnTotal(),
			subTotalPerGroup: self.subTotalPerGroup(),
			totalRowFormat: self.totalRowFormat(),
			outerGroupLayout: self.outerGroupLayout(),
			outerGroupPageBreak: self.outerGroupPageBreak(),
			outerGroupBandStyles: JSON.stringify(ko.toJS(self.outerGroupBandStyles())),
			headerStyle: self.getTableStyleJson(),
			hideReportName: self.HideReportName(),
			pivot: self.ReportType() == 'Pivot',
			pivotColumn: pivotData.pivotColumn,
			pivotFunction: pivotData.pivotFunction,
			onlyAndGroupInColumnDetail: hasOnlyAndGroupInDetail ? JSON.stringify(onlyAndGroupInDetailColumnDetails) : null,
			isSubReport: false,
			filterDetailsText: self.ShowFilterDetails() ? self.buildFilterDetailsPlainText(self.FilterGroups(), false) : '',
			defaultDateFormat: self.appSettings.defaultDateFormat || 'United States'
		}, 'xlsx');
	}

	self.downloadExcel = function () {
		self.runExcelDownload(false);
	}

	self.downloadExcelWithDrilldown = function () {
		self.runExcelDownload(true);
	}
	self.downloadExcelWithSubreport = function () {
		self.runExcelDownload(false, true);
	}
	self.downloadCsv = function () {
		if (self.isMatrix()) return self.exportMatrix('csv', true);
		var data = self.getExportJson();
		self.downloadExport("DownloadCsv", data, 'csv');
	}
	self.downloadReportJson = function () {
		var reportData = self.BuildReportData();
		downloadJson(JSON.stringify(reportData, null, 2), self.ReportName(), 'application/json')
		self.isExporting = false;
	};
	self.downloadXml = function () {
		var data = self.getExportJson();
		self.downloadExport("DownloadXml", data, 'xml');
	}
	self.getRenderedHtmlOutput = function () {
		if (self.ReportType() != 'Html') return '';
		try {
			var $candidates = $('.report-canvas .report-inner').filter(':visible');
			if (!$candidates.length) $candidates = $('.report-canvas .report-inner');
			var $inner = null;
			$candidates.each(function () {
				var vm = ko.dataFor(this);
				if (vm === self) { $inner = $(this); return false; }
			});
			if (!$inner && $candidates.length) $inner = $candidates.first();
			if ($inner && $inner.length) {
				var $area = $inner.find('.report-expanded-scroll').first();
				if (!$area.length) $area = $inner;
				var $clone = $area.clone();
				$clone.find('.report-spinner').remove();
				$clone.find('a[title="Edit sub report"]').remove();
				$clone.find('script').remove();
				var html = $clone.html() || '';
				if (html.trim()) return html;
			}
		} catch (e) { /* fall through to data-based fallback */ }

		var rd = self.ReportResult() && self.ReportResult().ReportData ? self.ReportResult().ReportData() : null;
		if (!rd || !rd.Rows || !rd.Rows.length) return '';
		var combined = '';
		for (var i = 0; i < rd.Rows.length; i++) {
			if (rd.Rows[i].renderedHtml) combined += rd.Rows[i].renderedHtml;
		}
		return combined;
	};

	self.downloadWord = function (pageSize, pageOrientation) {
		if (self.isMatrix()) return self.exportMatrix('docx', false, pageSize, pageOrientation);
		var data = self.getExportJson(pageSize, pageOrientation);
		data.headerStyle = self.getWordTableStyleJson();
		data.hideReportName = self.HideReportName();
		data.outerGroupLayout = self.outerGroupLayout();
		data.outerGroupPageBreak = self.outerGroupPageBreak();
		data.outerGroupBandStyles = JSON.stringify(ko.toJS(self.outerGroupBandStyles()));
		if (self.ReportType() == 'Html') {
			data.customHtml = encodeURIComponent(self.getRenderedHtmlOutput() || '');
			// the screen only has the current page, the server renders every row
			if (self.pager.totalRecords() > self.pager.pageSize() || self.pager.currentPage() > 1) {
				data.printUrl = options.printReportUrl;
				data.reportId = self.ReportID();
			}
		}
		self.downloadExport("DownloadWord", data, 'docx');
	}
	self.WordPage = new WordPageViewModel(self.downloadWord);
	self.preparePivotData = function () {
		var pivotColumn = _.filter(self.SelectedFields(), function (x) { return x.selectedAggregate() == 'Pivot'; });
		var pivotFunction = '';

		if (pivotColumn && pivotColumn.length > 0) {
			var lastPivot = pivotColumn[pivotColumn.length - 1];
			var lastPivotIndex = _.findIndex(self.SelectedFields(), function (x) { return x.fieldName == lastPivot.fieldName; });

			if (lastPivotIndex >= 0 && lastPivotIndex < self.SelectedFields().length - 1) {
				var nextValue = self.SelectedFields()[lastPivotIndex + 1];
				if (nextValue && nextValue.selectedAggregate()) pivotFunction = nextValue.selectedAggregate();
			}
		}

		return {
			pivotColumn: pivotColumn.length ? _.map(pivotColumn, function (x) { return x.fieldName; }).join(',') : '',
			pivotFunction: pivotFunction,
		};
	};

	self.exportSelectedReportJson = async function () {
		const selectedReports = _.filter(self.SavedReports(), function (r) {
			return r.isSelected && r.isSelected();
		});

		if (selectedReports.length === 0) {
			toastr.error("Please select at least one report before exporting!");
			return;
		}

		const reportsWithData = [];
		options.savedReports = self.SavedReports();

		await Promise.all(_.map(selectedReports, async function (r) {
			try {
				const reportview = new reportViewModel(options);
				reportview.adminMode = ko.observable(true);
				reportview.allFolders = self.allFolders;

				const response = await reportview.LoadReport(r.reportId, true, '', true, false);
				const reportData = response && response.UseStoredProc === false
					? reportview.BuildReportData()
					: (await reportview.loadProcs(), reportview.BuildReportData());

				reportsWithData.push({
					reportId: r.reportId,
					reportName: r.reportName,
					folder: r.folderName || "", // add folder name here
					data: reportData
				});
			} catch (err) {
				console.error(`Error exporting report ${r.reportName}:`, err);
				toastr.error(`Error exporting report: ${r.reportName}`);
			}
		}));

		if (reportsWithData.length === 0) {
			toastr.error("No valid reports found for export!");
			return;
		}

		const exportJson = JSON.stringify(reportsWithData, null, 2);
		downloadJson(exportJson, `SelectedReports.json`, 'application/json');
	};

	// Unit tests
	runUnitTests = function () {
		const assert = (description, condition) => {
			if (!condition) {
				console.error(`Test failed: ${description}`);
			} else {
				console.log(`Test passed: ${description}`);
			}
		};

		const testFormatDate = () => {
			var date = new Date(2024, 5, 13); // June 13, 2024

			// Test cases
			assert("Format 'yyyy-mm-dd'", self.formatDate(date, 'yyyy-mm-dd') === '2024-06-13');
			assert("Format 'dd/MM/yyyy'", self.formatDate(date, 'dd/MM/yyyy') === '13/Jun/2024');
			assert("Format 'd/M/yy'", self.formatDate(date, 'd/M/yy') === '13/6/24');
			assert("Format 'MM dd, yyyy'", self.formatDate(date, 'MM dd, yyyy') === 'Jun 13, 2024');
			assert("Format 'm/d/yy'", self.formatDate(date, 'm/d/yy') === '6/13/24');

			date = new Date(2024, 5, 1); // June 1, 2024
			assert("Format 'yyyy-mm-dd'", self.formatDate(date, 'yyyy-mm-dd') === '2024-06-01');
			assert("Format 'dd/MM/yyyy'", self.formatDate(date, 'dd/MM/yyyy') === '01/Jun/2024');
			assert("Format 'd/M/yy'", self.formatDate(date, 'd/M/yy') === '1/6/24');
			assert("Format 'MM dd, yyyy'", self.formatDate(date, 'MM d, yyyy') === 'Jun 1, 2024');
			assert("Format 'm/d/yy'", self.formatDate(date, 'm/d/yy') === '6/1/24');

			const date2 = new Date(2024, 0, 1); // January 1, 2024
			assert("Format 'yyyy-mm-dd' with single-digit day and month", self.formatDate(date2, 'yyyy-mm-dd') === '2024-01-01');
			assert("Format 'd/m/yy' with single-digit day and month", self.formatDate(date2, 'd/m/yy') === '1/1/24');
		};

		testFormatDate();
	};

};

var sqlFieldModel = function (options) {
	var self = this;
	options = options || {};

	var countInput = { label: 'Number of Characters', placeholder: 'e.g. 5' };
	var operations = [
		{ id: 'CASE', group: 'Logic', name: 'If / Then', layout: 'conditions', description: 'Return a value based on one or more conditions.' },
		{ id: 'COALESCE', group: 'Logic', name: 'First Available Value', layout: 'values', description: 'Return the first value that is not empty.' },
		{ id: 'ISNULL', group: 'Logic', name: 'Replace Empty Values', layout: 'field', hint: true, inputs: [{ label: 'Value to Use When Empty', placeholder: 'e.g. 0' }], description: 'Use another value when the field is empty.' },
		{ id: 'NULLIF', group: 'Logic', name: 'Empty When Equal', layout: 'compare', description: 'Return an empty value when the field equals a value.' },
		{ id: 'LEFT', group: 'Text', name: 'First Characters', layout: 'field', inputs: [countInput], description: 'Return characters from the start of the text.' },
		{ id: 'RIGHT', group: 'Text', name: 'Last Characters', layout: 'field', inputs: [countInput], description: 'Return characters from the end of the text.' },
		{ id: 'SUBSTRING', group: 'Text', name: 'Part of Text', layout: 'field', inputs: [{ label: 'Start Position', placeholder: 'e.g. 1' }, countInput], description: 'Return characters from the middle of the text.' },
		{ id: 'REPLACE', group: 'Text', name: 'Replace Text', layout: 'field', inputs: [{ label: 'Text to Find', placeholder: 'e.g. Inc.', text: true }, { label: 'Replace With', placeholder: 'Leave blank to remove the text', text: true, optional: true }], description: 'Replace every occurrence of some text.' },
		{ id: 'UPPER', group: 'Text', name: 'Uppercase', layout: 'field', description: 'Convert text to uppercase.' },
		{ id: 'LOWER', group: 'Text', name: 'Lowercase', layout: 'field', description: 'Convert text to lowercase.' },
		{ id: 'TRIM', group: 'Text', name: 'Trim Spaces', layout: 'field', description: 'Remove spaces from the start and end of the text.' },
		{ id: 'LENGTH', group: 'Text', name: 'Text Length', layout: 'field', description: 'Return the number of characters in the text.' },
		{ id: 'ROUND', group: 'Number', name: 'Round', layout: 'field', inputs: [{ label: 'Decimal Places', placeholder: 'e.g. 2' }], description: 'Round a number to the given decimal places.' },
		{ id: 'CEIL', group: 'Number', name: 'Round Up', layout: 'field', description: 'Round up to the nearest whole number.' },
		{ id: 'FLOOR', group: 'Number', name: 'Round Down', layout: 'field', description: 'Round down to the nearest whole number.' },
		{ id: 'ABS', group: 'Number', name: 'Absolute Value', layout: 'field', description: 'Return the number without its sign.' },
		{ id: 'MOD', group: 'Number', name: 'Remainder', layout: 'field', inputs: [{ label: 'Divide By', placeholder: 'e.g. 12' }], description: 'Return what is left after dividing.' },
		{ id: 'YEAR', group: 'Date', name: 'Year', layout: 'field', description: 'Return the year of a date.' },
		{ id: 'MONTH', group: 'Date', name: 'Month', layout: 'field', description: 'Return the month number of a date.' },
		{ id: 'DAY', group: 'Date', name: 'Day', layout: 'field', description: 'Return the day of the month of a date.' },
		{ id: 'Other', group: 'Custom SQL', name: 'Custom SQL', layout: 'sql', description: 'Write your own SQL expression.' }
	];
	_.forEach(operations, function (x) {
		x.inputs = x.inputs || [];
		x.tag = x.id === 'Other' || x.name.toUpperCase() === x.id ? '' : x.id;
	});

	self.operationGroups = _.uniq(_.map(operations, 'group'));
	self.operationGroup = ko.observable('');
	self.operation = ko.pureComputed(function () {
		var id = self.selectedSqlFunction() === 'IIF' ? 'CASE' : self.selectedSqlFunction();
		return _.find(operations, { id: id });
	});
	self.layout = ko.pureComputed(function () { return self.operation() ? self.operation().layout : ''; });
	self.operationDescription = ko.pureComputed(function () {
		var operation = self.operation();
		return operation && operation.layout !== 'sql' && operation.group === self.operationGroup() ? operation.description : '';
	});
	self.groupOperations = ko.pureComputed(function () {
		var items = _.filter(operations, { group: self.operationGroup() });
		return items.length > 1 ? items : [];
	});
	self.operationReady = ko.pureComputed(function () {
		return !!self.operation() && self.operation().group === self.operationGroup();
	});
	self.chooseOperation = function (item) {
		var before = self.operation();
		if (before !== item) {
			if (!before || !_.isEqual(before.inputs, item.inputs)) {
				self.inputValue('');
				self.inputValue2('');
			}
			if (item.layout !== 'field') self.clearSelectedField();
			self.selectedSqlFunction(item.id);
		}
	};
	self.operationGroup.subscribe(function (group) {
		var items = _.filter(operations, { group: group });
		if (items.length === 1) self.chooseOperation(items[0]);
	});

	self.selectedField = ko.observable();
	self.selectedFieldTableId = ko.observable();
	self.pickField = function (id, item) {
		self.selectedFieldTableId(item.tableId);
		self.selectedField(item.searchKey);
	};
	self.clearSelectedField = function () {
		self.selectedField(null);
		self.selectedFieldTableId(null);
	};
	self.selectedSqlFunction = ko.observable();
	self.inputValue = ko.observable();
	self.inputValue2 = ko.observable();
	self.operationInputs = ko.pureComputed(function () {
		return _.map(self.operation() ? self.operation().inputs : [], function (x, i) {
			return _.assign({ value: i ? self.inputValue2 : self.inputValue, hint: self.operation().hint }, x);
		});
	});
	self.inputMissing = function (input) {
		if (input.optional) return false;
		var value = input.value() == null ? '' : String(input.value());
		return !(input.text ? value : _.trim(value));
	};
	self.valueMissing = function () { return _.some(self.operationInputs(), self.inputMissing); };
	self.fieldMissing = function () { return self.layout() === 'field' && !self.selectedField(); };
	self.customSQL = ko.observable('');
	self.conditions = ko.observableArray([]);
	self.fieldSql = ko.observable();
	self.availableOperators = ko.observableArray(['=', '!=', '>', '<', '>=', '<=']);
	self.expression = ko.observable('');
	self.elseCase = ko.observable('');
	self.showErrors = ko.observable(false);
	self.newCondition = function (c) {
		c = c || {};
		return {
			field: ko.observable(c.field || ''),
			operator: ko.observable(c.operator || '='),
			value: ko.observable(c.value || ''),
			result: ko.observable(c.result || '')
		};
	};
	self.shownConditions = ko.pureComputed(function () {
		return self.layout() === 'compare' ? self.conditions().slice(0, 1) : self.conditions();
	});
	function parts(c) {
		return self.layout() === 'values' ? [c.field()] : self.layout() === 'compare' ? [c.field(), c.value()] : [c.field(), c.value(), c.result()];
	}
	function filled(c) { return _.filter(parts(c)).length; }
	function isComplete(c) { return filled(c) === parts(c).length; }
	function completeConditions() {
		return _.map(_.filter(self.shownConditions(), isComplete), function (c) {
			var x = { field: c.field(), operator: c.operator(), value: c.value(), result: c.result() };
			x.conditionDisplay = `${x.field} ${x.operator} ${x.value} THEN ${x.result}`;
			return x;
		});
	}
	self.toJSON = function () {
		return {
			selectedField: self.selectedField(),
			selectedFieldTableId: self.selectedFieldTableId(),
			selectedSqlFunction: self.selectedSqlFunction(),
			inputValue: encodeURIComponent(self.inputValue() == null ? '' : self.inputValue()),
			inputValue2: encodeURIComponent(self.inputValue2() == null ? '' : self.inputValue2()),
			fieldSql: encodeURIComponent(self.generateSQL()),
			customSQL: encodeURIComponent(self.customSQL()),
			conditions: completeConditions().map(c => ({
				...c,
				field: encodeURIComponent(c.field),
				value: encodeURIComponent(c.value),
				result: encodeURIComponent(c.result),
				conditionDisplay: encodeURIComponent(c.conditionDisplay)
			})),
			elseCase: encodeURIComponent(self.elseCase())
		};
	}

	self.fromJs = function (x) {
		self.selectedField(x.selectedField);
		self.selectedFieldTableId(x.selectedFieldTableId);
		self.selectedSqlFunction(x.selectedSqlFunction);
		self.inputValue(/^(null|undefined)?$/.test(x.inputValue || '') ? '' : decodeURIComponent(x.inputValue));
		self.inputValue2(decodeURIComponent(x.inputValue2 || ''));
		if (x.selectedSqlFunction === 'SUBSTRING' && !self.inputValue2() && self.inputValue().split(',').length === 2) {
			var range = self.inputValue().split(',');
			self.inputValue(_.trim(range[0]));
			self.inputValue2(_.trim(range[1]));
		}
		showOperationGroup();
		self.fieldSql(decodeURIComponent(x.fieldSql));
		self.customSQL(decodeURIComponent(x.customSQL));
		self.conditions((x.conditions || []).map(c => self.newCondition({
			field: decodeURIComponent(c.field),
			operator: c.operator,
			value: decodeURIComponent(c.value),
			result: decodeURIComponent(c.result)
		})));
		self.elseCase(decodeURIComponent(x.elseCase || ''));
		self.showErrors(false);
		addFirstCondition();
		// fields saved by the AI before this fix have an empty fieldSql but keep customSQL
		self.expression(self.fieldSql() || (self.selectedSqlFunction() == 'Other' ? self.customSQL() : ''));
	}

	self.clear = function () {
		self.clearSelectedField();
		self.selectedSqlFunction(null);
		self.inputValue(null);
		self.inputValue2(null);
		self.operationGroup('');
		self.customSQL('');
		self.conditions([]);
		self.expression('');
		self.elseCase('');
		self.showErrors(false);
	}

	self.isConditionalFunction = ko.pureComputed(function () {
		return ['conditions', 'values', 'compare'].includes(self.layout());
	});
	self.usesHints = ko.pureComputed(function () {
		return self.isConditionalFunction() || self.layout() === 'sql' || !!(self.operation() && self.operation().hint);
	});
	self.addCondition = function () { self.conditions.push(self.newCondition()); };
	function addFirstCondition() {
		if (self.isConditionalFunction() && !self.conditions().length) self.addCondition();
	}
	self.isConditionalFunction.subscribe(addFirstCondition);
	function showOperationGroup() {
		self.operationGroup(self.operation() ? self.operation().group : '');
	}
	self.selectedSqlFunction.subscribe(function () {
		self.showErrors(false);
		showOperationGroup();
	});
	self.removeCondition = function (item) {
		self.conditions.remove(item);
		addFirstCondition();
	};
	self.conditionInvalid = function (item, value) {
		return self.showErrors() && !value && (filled(item) > 0 || completeConditions().length === 0);
	};
	self.validateConditions = function () {
		if (!self.isConditionalFunction()) return true;
		var valid = completeConditions().length > 0 && _.every(self.shownConditions(), function (c) { return filled(c) === 0 || isComplete(c); });
		self.showErrors(!valid);
		return valid;
	};
	function quoted(value) {
		value = value == null ? '' : String(value);
		if (/^'.*'$/.test(value) && value.length > 1) value = value.slice(1, -1).replace(/''/g, "'");
		return "'" + value.replace(/'/g, "''") + "'";
	}
	function buildSQL() {
		var field = self.selectedField();
		var func = self.selectedSqlFunction();
		var final = self.elseCase() || 'NULL';
		var conditions = completeConditions();

		var sql = '';

		function buildNestedIIF(conditions, index) {
			if (index >= conditions.length) {
				return final;
			}

			var condition = conditions[index];
			var trueValue = condition.result || 'NULL';
			var falseValue = buildNestedIIF(conditions, index + 1);  // Recursively handle false case

			return `IIF(${condition.field} ${condition.operator} ${condition.value}, ${trueValue}, ${falseValue})`;
		}

		if (func === 'IIF') {
			if (conditions.length > 0) {
				sql = buildNestedIIF(conditions, 0);
			}
		} else if (func === 'CASE') {
			sql = 'CASE ';
			ko.utils.arrayForEach(conditions, function (condition) {
				sql += `WHEN ${condition.field} ${condition.operator} ${condition.value} THEN ${condition.result} `;
			});
			sql += `ELSE ${final || 'NULL'} END`;  // Use final condition or NULL
		} else if (func === 'COALESCE') {
			if (conditions.length > 0) {
				sql = `COALESCE(${_.map(conditions, 'field').join(', ')}, ${final})`;
			}
		} else if (func === 'NULLIF') {
			if (conditions.length > 0) {
				var condition = conditions[0];
				sql = `NULLIF(${condition.field}, ${condition.value})`;
			}
		} else if (func === 'ISNULL') {
			sql = `COALESCE({${field}}, ${self.inputValue()})`;
		} else if (func == 'Other') {
			sql = self.expression();
		} else if (func) {
			var values = _.map(self.operationInputs(), function (x) { return x.text ? quoted(x.value()) : x.value(); });
			sql = `${func}(${[`{${field}}`].concat(_.reject(values, function (x) { return x == null || x === ''; })).join(', ')})`;
		}
		return sql;
	}
	self.generateSQL = function () {
		var sql = buildSQL();
		self.fieldSql(sql);
		return sql;
	};
	self.sqlPreview = ko.pureComputed(function () {
		if (!self.operation() || self.layout() === 'sql' || self.fieldMissing() || self.valueMissing() || (self.isConditionalFunction() && !completeConditions().length)) return '';
		return buildSQL();
	});
}

ko.bindingHandlers.functionExpression = {
	init: function (element, valueAccessor) {
		var settings = valueAccessor();
		if (!window.CodeMirror) {
			ko.applyBindingsToNode(element, { textInput: settings.value });
			return;
		}
		element.value = settings.value() || '';
		var editor = settings.create(element);
		editor.on('change', function () { settings.value(editor.getValue()); });
		ko.computed({
			read: function () {
				var value = settings.value() || '';
				if (editor.getValue() !== value) editor.setValue(value);
			},
			disposeWhenNodeIsRemoved: element
		});
		ko.computed({
			read: function () {
				settings.layout();
				setTimeout(function () { editor.refresh(); }, 0);
			},
			disposeWhenNodeIsRemoved: element
		});
	}
};

var functionEditor = function (options, element) {
	var editor = CodeMirror.fromTextArea(element, {
		mode: 'text',
		lineNumbers: false,
		lineWrapping: false,
		matchBrackets: true,
		autoCloseBrackets: true,
		extraKeys: {
			"Ctrl-Space": "autocomplete",
			"Enter": function (cm) { return false; },
			"Shift-Enter": function (cm) { return false; },
			"Ctrl-Enter": function (cm) { }
		}
	});
	editor.getWrapperElement().classList.add("single-line-codemirror");

	function getValue() {
		return editor.getValue();
	}

	function setValue(text) {
		return editor.setValue(text);
	}

	function highlightText(editor) {
		editor.getAllMarks().forEach(mark => mark.clear());
		var content = editor.getValue();

		var functionPattern = /[a-zA-Z_]+\(/g;
		var fieldPattern = /\{[a-zA-Z_]+\.[a-zA-Z_]+\}/g;

		var match;
		while ((match = functionPattern.exec(content)) != null) {
			var from = editor.posFromIndex(match.index);
			var to = editor.posFromIndex(match.index + match[0].length);
			editor.markText(from, to, { className: 'cm-function-hint-text' });
		}


		while ((match = fieldPattern.exec(content)) != null) {
			var from = editor.posFromIndex(match.index);
			var to = editor.posFromIndex(match.index + match[0].length);
			editor.markText(from, to, { className: 'cm-field-hint-text' });
		}
	}


	editor.on("change", function () {
		highlightText(editor);
	});

	editor.on("inputRead", function (cm, event) {
		if (event.text.length === 1 || event.text[event.text.length - 1] === " ") {
			//CodeMirror.commands.autocomplete(editor, null, { completeSingle: false });
			setTimeout(function () {
				cm.showHint({
					completeSingle: false,
					autoSelect: false,
					hint: function (cm, callback) {
						// Custom hint logic
						var cursor = cm.getCursor();
						var token = cm.getTokenAt(cursor);
						var line = cm.getLine(cursor.line);
						var start = cursor.ch;
						while (start && /\w/.test(line.charAt(start - 1))) {
							--start;
						}
						var currentWord = line.slice(start, cursor.ch);
						var end = token.end;

						ajaxcall({
							url: options.apiUrl,
							data: {
								method: "/ReportApi/SearchFunction",
								model: JSON.stringify({
									token: currentWord,
									includeFields: true
								})
							},
							noBlocking: true
						}).done(function (results) {
							if (results.d) results = results.d;
							var list = results
								.map(function (item) {
									if (item.Type == 'Function') {
										var prms = item.Parameters.map(function (p) { return p.ParameterName }).join(", ");
										// For functions, show the function parameters
										return {
											text: item.Name + "(" + prms + ")",
											item: item,
											displayText: (item.DisplayName ?? item.Name) + " - " + (item.Description ?? "") + " (" + prms + ")",
											className: 'cm-function-hint'
										};
									} else {
										// For data fields, show the tablename.fieldname format
										return {
											text: "{" + item.Name + "}",
											item: item,
											displayText: "{" + item.Name + "}",
											className: 'cm-field-hint'
										};
									}
								});

							CodeMirror.showHint(cm, function () {
								return {
									list: list,
									from: CodeMirror.Pos(cursor.line, start),
									to: CodeMirror.Pos(cursor.line, cursor.ch)
								};
							}, { completeSingle: false, autoSelect: false });
						});
						return null;
					}
				});
			}, 100);
		}
	});

	return editor;

}

var dashboardViewModel = function (options) {
	var self = this;
	options.isDashboard = true;
	self.dashboards = ko.observableArray(options.dashboards || []);
	self.adminMode = ko.observable(false);
	// Permissions granted without Admin Mode (Users & Access page). They only show the matching options;
	// the server checks every one of them again, limited to the user's own Client Id.
	self.permissions = ko.observableArray((options.userSettings && options.userSettings.permissions) || []);
	self.hasPermission = function (key) { return self.permissions().indexOf(key) >= 0; };
	self.canManageAccess = ko.pureComputed(function () { return self.adminMode() || self.hasPermission('ManageAccess'); });
	self.canManageHeaderFooter = ko.pureComputed(function () { return self.adminMode() || self.hasPermission('ManageHeaderFooter'); });
	self.canViewSql = ko.pureComputed(function () { return self.adminMode() || self.hasPermission('ViewSql'); });
	self.currentUserId = options.userSettings.currentUserId || options.currentUserId;
	window.currentUserId = self.currentUserId || window.currentUserId;
	self.currentUserRole = (options.userSettings.currentUserRoles || options.currentUserRole || []).join();
	self.currentUserName = options.userSettings.currentUserName;
	self.clientId = options.userSettings.clientId;
	self.clientIdLabelText = ko.observable('Client Id');
	self.clientIdOptions = ko.observableArray([]);
	self.reportsAndFolders = ko.observableArray([]);
	self.selectedReportCount = ko.pureComputed(function () {
		var n = 0;
		_.forEach(self.reportsAndFolders(), function (f) { _.forEach(f.reports, function (r) { if (r.selected()) n++; }); });
		return n;
	});
	self.allowAdmin = ko.observable(options.allowAdmin);
	self.FlyFilters = ko.observableArray([]);
	self.ReportID = ko.observable(0);
	self.tables = [];
	self.procs = [];
	self.folders = [];
	self.savedReports = [];
	self.activeDesign = ko.observable(false);
	self.ChartDrillDownData = ko.observable();
	self.selectedStyle = ko.observable('default');
	self.DontExecuteOnRun = ko.observable(false);
	self.isDashboardFilters = true; 
	self.flyFilterPanelOpen = ko.observable(false);
	self.searchReports = ko.observable('');
	self.arrangeDashboard = ko.observable(false);
	self.ReportResult = ko.observable({
		ReportSql: ko.observable()		
	});
	self.isModalOpen = ko.observable(false);
	self.isDirty = ko.observable(false);
	self.lineSeparators = ko.observableArray([]);
	self.textWidgets = ko.observableArray([]);
	$(document).on('shown.bs.modal', '.modal', function () {
		self.isModalOpen(true);
	});

	$(document).on('hidden.bs.modal', '.modal', function () {
		const anyOpen = $('.modal.show').length > 0;
		self.isModalOpen(anyOpen);
	});
	self.setupDirtyCheckForDashboard = function () {
		const $modal = $('#add-dashboard-modal');
		$modal.find('#add-dash-name, textarea, input[type="checkbox"]')
			.off('change.inputDirtyCheck input.inputDirtyCheck')
			.on('change.inputDirtyCheck input.inputDirtyCheck', function () {
				self.isDirty(true);
			});
	};
	var currentDash = options.dashboardId > 0
		? (_.find(self.dashboards(), { id: options.dashboardId }) || { name: '', description: '', canManage: true })
		: (self.dashboards().length > 0 ? self.dashboards()[0] : { name: '', description: '', canManage: true });

	self.CanSaveReports = ko.observable(true);
	self.CanCreateDashboards = ko.observable(true);
	self.appSettings = {
		allowUsersToCreateReports: true,
		allowUsersToCreateDashboards: true,
		allowUsersToManageFolders: true,
		useClientIdInAdmin: false,
		useSqlBuilderInAdminMode: false,
		useSqlCustomField: false,
		noFolders: false,
		noDefaultFolder: false,
		showEmptyFolders: false,
		useAltPdf: false,
		exportRowLimit: 0,
		exportRowLimitMode: 'warn',
		useAltPivot: false,
		dontXmlExport: false,
		dontWordExport: false,
		usePromptBuilder: true,
		showPageSize: false,
		canCopyReport: true,
		useFunctions: false,
		showImportExport: ko.observable(false),
		showScheduling: ko.observable(false),
		showDesignerHints: true,
		defaultDateFormat: 'United States',
		aiProvider: '',
		aiEnabled: false
	};

	self.loadAppSettings = function () {
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetAccountSettings",
				model: "{}"
			}
		}).done(function (x) {
			if (x.d) { x = x.d; }
			if (x.result) { x = x.result; }
			x = x || {
				allowUsersToCreateReports: true,
				allowUsersToManageFolders: true
			};
			self.appSettings.useClientIdInAdmin = x.useClientIdInAdmin;
			self.appSettings.allowUsersToCreateReports = x.allowUsersToCreateReports !== false;
			self.appSettings.allowUsersToCreateDashboards = x.allowUsersToCreateDashboards !== false;
			self.clientIdLabelText(x.clientIdLabel || 'Client Id');
			// Normalize entries (plain ids or { id, text }) for the client id dropdown.
			var _clients = (options.userSettings && Array.isArray(options.userSettings.clientIds)) ? options.userSettings.clientIds : [];
			self.clientIdOptions(_.map(_clients, function (c) {
				return (c && typeof c === 'object') ? { id: c.id || c.Id || '', text: c.text || c.Text || c.id || c.Id || '' } : { id: c, text: c };
			}));
			if (options.userSettings && options.userSettings.clientIdLabel) self.clientIdLabelText(options.userSettings.clientIdLabel);
			self._cansavereports = x.allowUsersToCreateReports !== false;
			self.CanSaveReports(self.adminMode() ? true : self._cansavereports);

			self.CanCreateDashboards(x.allowUsersToCreateDashboards !== false);
			self.appSettings.useSqlBuilderInAdminMode = x.useSqlBuilderInAdminMode;
			self.appSettings.useSqlCustomField = x.useSqlCustomField;
			self.appSettings.noFolders = x.noFolders;
			self.appSettings.noDefaultFolder = x.noDefaultFolder;
			self.appSettings.showEmptyFolders = x.showEmptyFolders;
			self.appSettings.useAltPdf = x.useAltPdf;
			self.appSettings.exportRowLimit = parseInt(x.exportRowLimit) || 0;
			self.appSettings.exportRowLimitMode = x.exportRowLimitMode === 'block' ? 'block' : 'warn';
			self.appSettings.useAltPivot = x.useAltPivot;
			self.appSettings.dontXmlExport = x.dontXmlExport;
			self.appSettings.dontWordExport = x.dontWordExport;
			self.appSettings.usePromptBuilder = x.usePromptBuilder;
			self.appSettings.showPageSize = x.showPageSize;
			self.appSettings.canCopyReport = x.canCopyReport;
			self.appSettings.useFunctions = x.useFunctions;
			self.appSettings.showDesignerHints = x.showDesignerHints !== false;
			self.appSettings.defaultDateFormat = x.defaultDateFormat || 'United States';
			self.appSettings.aiProvider = x.aiProvider || '';
			self.appSettings.aiEnabled = x.aiEnabled === true || (x.aiProvider && x.aiProvider !== '');
			self.appSettings.showImportExport(x.showImportExport);
			self.appSettings.showScheduling(x.showScheduling);
			if (typeof window !== 'undefined') {
				window._defaultDateFormat = (self.dateFormatMappings && self.dateFormatMappings[self.appSettings.defaultDateFormat]) || null;
			}
		});
	}

	self.dashboard = {
		Id: ko.observable(currentDash.id),
		Name: ko.observable(currentDash.name),
		Description: ko.observable(currentDash.description),
		manageAccess: manageAccess(options),
		scheduleBuilder: new scheduleBuilder(options.userId, options.getTimeZonesUrl, self.appSettings, options.apiUrl, options.previewEmailListUrl),
		PdfPage: new PdfPageViewModel(),
		WordPage: new WordPageViewModel()
	};
	self.dateFormatMappings = {
		'United States': 'mm/dd/yy',
		'United Kingdom': 'dd/mm/yy',
		'New Zealand': 'dd/mm/yy',
		'France': 'dd/mm/yy',
		'German': 'dd.mm.yy',
		'Spanish': 'dd/mm/yy',
		'Chinese': 'yy/mm/dd'
	};
	self.currentDashboard = ko.observable(currentDash);
	self.selectDashboard = ko.observable(currentDash.id);
	self.hasDashboard = ko.computed(function () {
		return self.currentDashboard() && self.currentDashboard().id > 0;
	});
	self.isOverlap = ko.observable(false);
	self.loadDashboard = function (dashboardId) {
		self.arrangeDashboard(false);
		return ajaxcall({
			url: options.loadSavedDashbordUrl,
			data: { id: dashboardId, adminMode: self.adminMode(), applyClientInAdmin: self.appSettings.useClientIdInAdmin }
		}).done(function (reportsData) {
			let resultGrid = self.checkOverlaps(reportsData);
			if (resultGrid.length > 0) {
				self.isOverlap(true);
			}
			if (reportsData.d) reportsData = reportsData.d;
			var reports = [];
			_.forEach(reportsData, function (r) {
				if (r.IsWidget === false && r.ReportId > 0) {
					reports.push({ reportSql: r.ReportSql, reportId: r.ReportId, reportFilter: r.ReportFilter, connectKey: r.ConnectKey, x: r.X, y: r.Y, width: r.Width, height: r.Height });
				}
				else {
					let settings = {};
					try {
						settings = r.WidgetSettings ? JSON.parse(r.WidgetSettings) : {};
					} catch (e) {
						settings = {};
					}
					const widgetId = settings.WidgetId || r.Id;
					const widget = settings.Widget;
					if (widget && widget.type === 'separator') {
						self.addLineSeparator({
							id: widgetId,
							x: r.X,
							y: r.Y,
							width: r.Width,
							height: r.Height,
							color: widget.color,
							thickness: widget.thickness
						},true);
					}
					else if (widget && widget.type === 'text') {
						self.addTextWidget({
							id: widgetId,      
							x: r.X,
							y: r.Y,
							width: r.Width,
							height: r.Height,
							text: widget.text || '',
							backColor: widget.backColor,
							border: widget.border,
							borderColor: widget.borderColor
						},true);
					}
				}
			});

			var currentDash = dashboardId > 0
				? (_.find(self.dashboards(), { id: dashboardId }))
				: (self.dashboards().length > 0 ? self.dashboards()[0] : null);

			if (currentDash == null) {
				var list = '';
				_.forEach(reports, function (r) {
					list += (list ? ',' : '') + r.reportId;
				});
				currentDash = { id: dashboardId, name: self.dashboard.Name(), description: self.dashboard.Description(),selectedReports:list, canManage: true };
				if (dashboardId > 0) {
					self.dashboards.push(currentDash);
				}
			}

			self.dashboard.Id(currentDash.id);
			self.dashboard.Name(currentDash.name);
			self.dashboard.Description(currentDash.description);
			self.dashboard.scheduleBuilder.fromJs(currentDash.schedule);
			self.currentDashboard(currentDash);
			self.loadDashboardReports(reports, false);
		});
	}

	self.getDashboards = function (reloadCurrent) {
		return ajaxcall({
			url: options.getDashbordsUrl+ '?adminMode=' + self.adminMode(),
			noBlocking: true
		}).done(function (dashboardData) {
			if (dashboardData && dashboardData.noAccount === true) {
				$("#noaccountModal").modal('show');
				return;
			}
            self.dashboards([]);
			_.forEach(dashboardData, function (d) {
				self.dashboards.push({ id: d.Id, name: d.Name, description: d.Description, selectedReports: d.SelectedReports, schedule: d.Schedule, userId: d.UserId, userRoles: d.UserRoles, viewOnlyUserId: d.ViewOnlyUserId, viewOnlyUserRoles: d.ViewOnlyUserRoles, clientId: d.ClientId, canManage: d.CanManage, displayOrder: d.DisplayOrder });
			});
			var currentId = self.currentDashboard() ? self.currentDashboard().id : 0;
			var dashboardId = _.find(self.dashboards(), { id: currentId }) ? currentId
				: (self.dashboards().length > 0 ? self.dashboards()[0].id : 0);
			if (dashboardId != self.currentDashboard().id) {
				self.selectDashboard(dashboardId); // loads it through the subscriber
			} else if (reloadCurrent || dashboardId == 0) {
				self.reports([]);
				self.lineSeparators([]);
				self.textWidgets([]);
				clearDashboardGrid();
				self.loadDashboard(dashboardId);
			}
		});
	}

	self.saveDashboardOrder = function () {
		var ids = _.map(self.dashboards(), function (d) { return d.id; });
		ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/SaveDashboardOrder",
				model: JSON.stringify({ dashboardIds: ids.join(',') })
			}
		}).done(function () {
			toastr.success('Dashboard order saved');
		});
	};

	self.editDashboardTab = function (dashboard) {
		self.selectDashboard(dashboard.id);
		self.editDashboard();
		$('#add-dashboard-modal').modal('show');
	};

	self.checkOverlaps =function (widgets) {
		let overlaps = [];
		for (let i = 0; i < widgets.length; i++) {
			for (let j = i + 1; j < widgets.length; j++) {
				let a = widgets[i];
				let b = widgets[j];
				let overlapX = a.X < b.X + b.Width && a.X + a.Width > b.X;
				let overlapY = a.Y < b.Y + b.Height && a.Y + a.Height > b.Y;
				if (overlapX && overlapY) {
					overlaps.push({
						box1: `Box ${i + 1} (x:${a.X}, y:${a.Y}, w:${a.Width}, h:${a.Height})`,
						box2: `Box ${j + 1} (x:${b.X}, y:${b.Y}, w:${b.Width}, h:${b.Height})`
					});
				}
			}
		}
		return overlaps;
	}

	var clearDashboardGrid = function () {
		var gridEl = document.querySelector('.grid-stack:not(.dash-preview-grid)');
		if (!gridEl || !gridEl.gridstack) return;
		gridEl.gridstack.removeAll(false);
		_.forEach(gridEl.querySelectorAll(':scope > .grid-stack-item'), function (item) { ko.removeNode(item); });
	};

	self.selectDashboard.subscribe(function (newValue) {
		if (newValue != self.currentDashboard().id) {			
			self.reports([]);
			self.lineSeparators([]);
			self.textWidgets([]);
			clearDashboardGrid();
			self.loadDashboard(newValue);
		}
	});
	self.reportsInSearch = ko.observableArray([]);
	self.searchReports.subscribe(function (searchReports) {
		var filteredReports = [];
		self.reportsAndFolders().forEach(function (folder) {
			var filterReports = folder.reports.filter(function (report) {
				var reportNameLower = report.reportName?.toLowerCase();
				var reportDescriptionLower = report.reportDescription?.toLowerCase();
				var searchReportsLower = searchReports.toLowerCase();
				return reportNameLower.includes(searchReportsLower) || reportDescriptionLower?.includes(searchReportsLower);
			});
			filteredReports = filteredReports.concat(filterReports);
		});
		self.reportsInSearch(filteredReports);
	});

	self.newDashboard = function () {
		self.clearAiAssistant();
		$("#add-dash-name").removeClass("is-invalid");
		self.dashboard.Id(0);
		self.dashboard.Name('');
		self.dashboard.Description('');		
		self.dashboard.manageAccess.applyDefaultSettings();
		self.dashboard.scheduleBuilder.clear();
		_.forEach(self.reportsAndFolders(), function (f) {
			_.forEach(f.reports, function (r) {
				r.selected(false);
			});
		});
		self.setupDirtyCheckForDashboard();
	};

	self.editDashboard = function () {
		self.clearAiAssistant();
		$("#add-dash-name").removeClass("is-invalid");
		self.dashboard.Id(self.currentDashboard().id);
		self.dashboard.Name(self.currentDashboard().name);
		self.dashboard.Description(self.currentDashboard().description);
		self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.users, self.currentDashboard().userId || '');
		self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.userRoles, self.currentDashboard().userRoles || '');
		self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.viewOnlyUserRoles, self.currentDashboard().viewOnlyUserRoles || '');
		self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.viewOnlyUsers, self.currentDashboard().viewOnlyUserId || '');
		self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.deleteOnlyUserRoles, self.currentDashboard().deleteOnlyUserRoles || '');
		self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.deleteOnlyUsers, self.currentDashboard().deleteOnlyUserId || '');
		self.dashboard.manageAccess.clientId(self.currentDashboard().clientId || '');

		var selectedReports = (self.currentDashboard().selectedReports || '').split(',');
		_.forEach(self.reportsAndFolders(), function (f) {
			_.forEach(f.reports, function (r) {
				r.selected(selectedReports.indexOf(r.reportId.toString()) >= 0);
			});
		});
		self.setupDirtyCheckForDashboard();
	};

	self.openDashboardAccessModal = function () {
		if (!self.currentDashboard()) return;
		self.editDashboard();
		$('#manage-access-modal').modal('show');
	};
	self.saveDashboardAccess = function () {
		var current = self.currentDashboard();
		if (!current) return;
		var access = self.dashboard.manageAccess;
		var saved = {
			clientId: access.clientId() || '',
			userId: access.getAsList(access.users),
			userRole: access.getAsList(access.userRoles),
			viewOnlyUserId: access.getAsList(access.viewOnlyUsers),
			viewOnlyUserRole: access.getAsList(access.viewOnlyUserRoles)
		};
		return ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/SaveDashboardAccess",
				model: JSON.stringify({ dashboardId: current.id, accessJson: JSON.stringify(saved), adminMode: self.adminMode() })
			}
		}).done(function () {
			toastr.success('Access changes saved');
			current.clientId = saved.clientId;
			current.userId = saved.userId;
			current.userRoles = saved.userRole;
			current.viewOnlyUserId = saved.viewOnlyUserId;
			current.viewOnlyUserRoles = saved.viewOnlyUserRole;
			$('#manage-access-modal').modal('hide');
		}).fail(function (x) {
			// An older Api without SaveDashboardAccess: admins save the way they did before
			if (x && x.status >= 500 && self.adminMode()) {
				if (self.saveDashboard()) $('#manage-access-modal').modal('hide');
				return;
			}
			var r = x && x.responseJSON;
			toastr.error((r && (r.Message || r.message || r.result)) || 'Failed to save access changes');
		});
	};

	self.removeReportFromDashboard = function (reportId) {
		bootbox.confirm("Are you sure you would like to remove this Report from the Dashboard?", function (result) {
			if (result) {
				if (reportId == 0) {
					removeNewReportWidget();
					return;
				}

				var current = self.currentDashboard();
				if (current) {
					self.dashboard.Id(current.id);
					self.dashboard.Name(current.name);
					self.dashboard.Description(current.description);
					self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.users, current.userId || '');
					self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.userRoles, current.userRoles || '');
					self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.viewOnlyUserRoles, current.viewOnlyUserRoles || '');
					self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.viewOnlyUsers, current.viewOnlyUserId || '');
					self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.deleteOnlyUserRoles, current.deleteOnlyUserRoles || '');
					self.dashboard.manageAccess.setupList(self.dashboard.manageAccess.deleteOnlyUsers, current.deleteOnlyUserId || '');
					self.dashboard.manageAccess.clientId(current.clientId || '');
				}

				var match = false;

				var selectedReports = (self.currentDashboard().selectedReports || '').split(',');
				_.forEach(self.reportsAndFolders(), function (f) {
					_.forEach(f.reports, function (r) {
						r.selected(selectedReports.indexOf(r.reportId.toString()) >= 0);
						if (r.reportId == reportId && r.selected()) {
							match = true;
							r.selected(false);
						}
					});
				});

				if (match) {
					self.saveDashboard();
				} else {
					toastr.warning("Report not found in current dashboard list");
				}
			}
		});
	}
	self.onModalCloseClicked = function () {
		const $modal = $('#add-dashboard-modal');
		if ($modal == null) return;
		if (self.isDirty()) {
			bootbox.confirm("You have unsaved changes. Do you want to discard them?", function (result) {
				if (result) {
					self.isDirty(false);
				} else {
					$modal.modal('show');
				}
			});
		}
	};
	// Schedule Dashboard Modal
	self.scheduleDashboardModal = {
		dashboardId: ko.observable(null),
		dashboardName: ko.observable(''),
		saveSchedule: function () {
			var scheduleData = self.dashboard.scheduleBuilder.toJs();

			// If schedule is unchecked, confirm removal
			if (!scheduleData) {
				bootbox.confirm("Are you sure you want to remove the schedule for this dashboard?", function (r) {
					if (r) {
						ajaxcall({
							url: options.apiUrl,
							data: {
								method: "/ReportApi/DeleteDashboardSchedule",
								model: JSON.stringify({
									adminMode: self.adminMode(),
									dashboardId: self.scheduleDashboardModal.dashboardId()
								})
							}
						}).done(function (result) {
							toastr.success('Schedule removed successfully');
							$('#modal-schedule-dashboard').modal('hide');
						}).fail(function (err) {
							toastr.error('Failed to remove schedule');
						});
					}
				});
				return;
			}

			// Validate required fields
			var modal = $('#modal-schedule-dashboard');
			var curInputs = modal.find('input[required]:visible, select[required]:visible');
			var isValid = true;
			curInputs.removeClass('is-invalid');
			for (var i = 0; i < curInputs.length; i++) {
				if (!curInputs[i].checkValidity || !curInputs[i].checkValidity()) {
					isValid = false;
					$(curInputs[i]).addClass('is-invalid');
				}
			}
			var emailInput = modal.find('input[data-bind*="emailTo"]');
			var emailListSelect = modal.find('select[data-bind*="emailQueryId"]');
			emailListSelect.removeClass('is-invalid');
			// In Email List mode the addresses come from the list, so only the list itself is required.
			var usesEmailQuery = scheduleData.UseEmailQuery === true;
			if (usesEmailQuery && !(scheduleData.EmailQueryId > 0)) {
				emailListSelect.addClass('is-invalid');
				toastr.error('Please choose an Email List');
				return;
			}
			var emailMissing = !usesEmailQuery && (!scheduleData.EmailTo || scheduleData.EmailTo.trim() === '');
			if (emailMissing) emailInput.addClass('is-invalid');
			if (!isValid || emailMissing) {
				toastr.error(emailMissing ? 'Email is required to save a schedule' : 'Please complete the required fields');
				return;
			}

			// Validate each comma-separated email address
			var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
			var emails = (scheduleData.EmailTo || '').split(',').map(function (e) { return e.trim(); }).filter(function (e) { return e !== ''; });
			if (!usesEmailQuery && !emails.every(function (e) { return emailRegex.test(e); })) {
				emailInput.addClass('is-invalid');
				toastr.error('Please enter valid email address(es)');
				return;
			}

			// Save the schedule
			ajaxcall({
				url: options.apiUrl.replace('CallReportApi', 'CallPostReportApi'),
				type: 'POST',
				data: JSON.stringify({
					method: "/ReportApi/SaveDashboardSchedule",
					model: JSON.stringify({
						adminMode: self.adminMode(),
						dashboardId: self.scheduleDashboardModal.dashboardId(),
						scheduleData: JSON.stringify(scheduleData)
					})
				})
			}).done(function (result) {
				toastr.success('Schedule saved successfully');
				$('#modal-schedule-dashboard').modal('hide');
			}).fail(function (err) {
				toastr.error('Failed to save schedule');
			});
		}
	};

	self.openDashboardScheduleModal = function (onceExt) {
		var presetOnce = typeof onceExt === 'string' ? onceExt : '';
		var dashId = self.dashboard.Id();
		var dashName = self.dashboard.Name();
		self.scheduleDashboardModal.dashboardId(dashId);
		self.scheduleDashboardModal.dashboardName(dashName);

		// Load existing schedule for this dashboard and user
		ajaxcall({
			url: options.apiUrl,
			data: {
				method: "/ReportApi/GetDashboardSchedule",
				model: JSON.stringify({
					adminMode: self.adminMode(),
					dashboardId: dashId
				})
			},
			noBlocking: true
		}).done(function (result) {
			if (result && result.d) { result = result.d; }
			if (result && result.result) { result = result.result; }

			// Load the schedule data into the scheduleBuilder, or reset if none exists
			var existing = result && result.SelectedOption ? result : null;
			self.dashboard.scheduleBuilder.fromJs(existing);
			if (presetOnce && !existing) presetScheduleOnce(self.dashboard.scheduleBuilder, presetOnce);
			$('#modal-schedule-dashboard').modal('show');
		}).fail(function () {
			self.dashboard.scheduleBuilder.fromJs(null);
			if (presetOnce) presetScheduleOnce(self.dashboard.scheduleBuilder, presetOnce);
			$('#modal-schedule-dashboard').modal('show');
		});
	};

	self.saveDashboard = function () {
		$("#add-dash-name").removeClass("is-invalid");

		if (!self.dashboard.Name()) {
			toastr.error('Dashboard name is required');
			$("#add-dash-name").addClass("is-invalid");
			return false;
		}

		var drafts = _.filter(self.aiDraftWidgets(), function (d) { return d.selected(); });
		if (!drafts.length) {
			saveDashboardNow([]);
		} else {
			saveAiDrafts(drafts)
				.done(function (ids) { saveDashboardNow(ids); })
				.fail(function (why) { toastr.error('Could not save the new widgets: ' + why); });
		}
		return true;
	};

	var saveDashboardNow = function (newReportIds) {
		var list = '';
		_.forEach(self.reportsAndFolders(), function (f) {
			_.forEach(f.reports, function (r) {
				if (r.selected()) list += (list ? ',' : '') + r.reportId;
			});
		});
		_.forEach(newReportIds, function (id) { list += (list ? ',' : '') + id; });
		var model = {
			id: self.dashboard.Id() || 0,
			name: self.dashboard.Name(),
			description: self.dashboard.Description(),
			selectedReports: list,
			userIdAccess: self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.users),
			viewOnlyUserId: self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.viewOnlyUsers),
			deleteOnlyUserId: self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.deleteOnlyUsers),
			userRolesAccess: self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.userRoles),
			viewOnlyUserRoles: self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.viewOnlyUserRoles),
			deleteOnlyUserRoles: self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.deleteOnlyUserRoles),
			clientIdToUpdate: self.dashboard.manageAccess.clientId(),
			adminMode: self.adminMode(),
			schedule: JSON.stringify(self.dashboard.scheduleBuilder.toJs()),
		};

		ajaxcall({
			url: options.apiUrl.replace('CallReportApi', 'CallPostReportApi'),
			type: 'POST',
			data: JSON.stringify({
				method: "/ReportApi/SaveDashboard",
				model: JSON.stringify(model)
			})
		}).done(function (result) {
			if (result.d) { result = result.d; }
			if (result.result) { result = result.result; }
			var currentdashboard = _.find(self.dashboards(), { id: self.dashboard.Id() });
			if (currentdashboard) {
				currentdashboard.selectedReports = list;
				currentdashboard.name = self.dashboard.Name();
				currentdashboard.description = self.dashboard.Description();
				currentdashboard.userId = self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.users);
				currentdashboard.viewOnlyUserId = self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.viewOnlyUsers);
				currentdashboard.deleteOnlyUserId = self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.deleteOnlyUsers);
				currentdashboard.userRoles = self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.userRoles);
				currentdashboard.viewOnlyUserRoles = self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.viewOnlyUserRoles);
				currentdashboard.deleteOnlyUserRoles = self.dashboard.manageAccess.getAsList(self.dashboard.manageAccess.deleteOnlyUserRoles);
				currentdashboard.clientId = self.dashboard.manageAccess.clientId();
			}

			toastr.success("Dashboard saved successfully");
			savePreviewLayout(result.id).always(function () {
				self.aiDraftWidgets([]);
				$('#add-dashboard-modal').modal('hide');
				setTimeout(function () {
					self.reports([]);
					self.lineSeparators([]);
					self.textWidgets([]);
					clearDashboardGrid();
					var loaded = self.loadDashboard(result.id);
					if (loaded && loaded.done) loaded.done(function () { setTimeout(self.drawChart, 1500); });
				}, 500);
			});
		});
	};

	self.deleteDashboard = function () {
		bootbox.confirm("Are you sure you would like to Delete this Dashboard?", function (r) {
			if (r) {
				ajaxcall({
					url: options.apiUrl,
					data: {
						method: "/ReportApi/DeleteDashboard",
						model: JSON.stringify({ dashboardId: self.currentDashboard().id, adminMode: self.adminMode() })
					}
				}).done(function (result) {
					toastr.success("Dashboard deleted successfully");
					$('#add-dashboard-modal').modal('hide');
					setTimeout(function () {
						self.getDashboards();
					}, 500);
				});
			}
		});
	};

	self.reports = ko.observableArray([]);

	self.drawChart = function () {
		_.forEach(self.reports(), function (x) {
			x.skipDraw = false;
			var data = null;
			try { data = x.ReportResult().ReportData(); } catch (e) { }
			if (data) { x.DrawChart(); return; }
			if (x._drawOnDataSub || !x.ReportResult()) return;
			x._drawOnDataSub = x.ReportResult().ReportData.subscribe(function (newData) {
				if (newData) x.DrawChart();
			});
		});
	};

	self.resetChartSizes = function () {
		_.forEach(self.reports(), function (x) {
			var id = x.ReportID();
			try { localStorage.removeItem('chart_dimensions_' + id); } catch (e) { }
			var el = document.getElementById('chart_div_' + id);
			if (el) { el.style.width = ''; el.style.height = ''; el.style.maxWidth = ''; }
		});
		self.drawChart();
		toastr.success('Chart sizes reset to fit their widgets');
	};
	self.getCardBackground = function (item) {
		if (!item) return "";
		if (item.ReportResult()?.ReportData()?.BackColor) {
			return item.ReportResult()?.ReportData()?.BackColor;
		}
		return "";
	};
	self.selectedReport = ko.observable(null);
	self.skipGridRefresh = false;
	function hasNewReportWidget() {
		return document.querySelector('.grid-stack-item[gs-id="0"]') !== null;
	}
	function removeNewReportWidget() {
		const grid = document.querySelector('.grid-stack:not(.dash-preview-grid)')?.gridstack;
		if (!grid) return;

		const zeroWidgets = document.querySelectorAll('.grid-stack-item[gs-id="null"]');
		zeroWidgets.forEach(widget => {
			grid.removeWidget(widget);
		});

		self.reports.remove(function (r) { return r.ReportID() == 0; });
		self.RefreshAllReports();
	}

	self.removeNewReport = function () {
		removeNewReportWidget();
	};

	function refreshGrid(reports, skipGridRefresh) {
		if (skipGridRefresh === true) {
			self.skipGridRefresh = false;
			return;
		}

		const grid = document.querySelector('.grid-stack:not(.dash-preview-grid)')?.gridstack;
		if (!grid) return;

		grid.removeAll(false);
		grid.batchUpdate();

		const gridItems = grid.el.querySelectorAll(':scope > .grid-stack-item');
		const placed = [];
		let i = 0;

		gridItems.forEach(item => {
				const x = parseInt(item.getAttribute('gs-x'));
				const y = parseInt(item.getAttribute('gs-y'));
				const width = parseInt(item.getAttribute('gs-w'));
				const height = parseInt(item.getAttribute('gs-h'));
				const id = item.getAttribute('gs-id');
				//const id = reports[i]?.reportId || reports[i]?.ReportID() || 0;
				i++;
				item.setAttribute('gs-id', id);
				item.setAttribute('gs-x', x || 0);
				item.setAttribute('gs-y', y || 0);
				item.setAttribute('gs-w', width || 1);
				item.setAttribute('gs-h', height || 1);
				grid.makeWidget(item);
				placed.push({ item: item, x: x || 0, y: y || 0 });
		});
		grid.batchUpdate(false);
		placed.forEach(function (m) {
			const node = m.item.gridstackNode;
			if (node.x !== m.x || node.y !== m.y) self.updatePosition(_.assign(node, { type: m.item.getAttribute('data-type') }));
		});

		if (!self.arrangeDashboard()) {
			grid.enableMove(false);
			grid.enableResize(false);
		}

		self.skipGridRefresh = false;
	}

	function reportOptions(x, extra) {
		return _.extend({
			runReportUrl: options.runReportUrl,
			runExportUrl: options.runExportUrl,
			execReportUrl: options.execReportUrl,
			reportWizard: options.reportWizard,
			runLinkReportUrl: options.runLinkReportUrl,
			fieldOptionsModal: options.fieldOptionsModal,
			linkModal: options.linkModal,
			lookupListUrl: options.lookupListUrl,
			runReportApiUrl: options.runReportApiUrl,
			apiUrl: options.apiUrl,
			reportFilter: x.reportFilter,
			reportMode: "dashboard",
			reportSql: x.reportSql,
			reportId: x.reportId,
			reportConnect: x.connectKey,
			userSettings: options.userSettings,
			users: options.users,
			userRoles: options.userRoles,
			skipDraw: true,
			printReportUrl: options.printReportUrl,
			dataFilters: options.dataFilters,
			getTimeZonesUrl: options.getTimeZonesUrl,
			arrangeDashboard: self.arrangeDashboard,
			appSettings: self.appSettings,
			dashboardId: self.currentDashboard().id
		}, extra || {});
	}

	function buildReport(x, i) {
		var report = new reportViewModel(reportOptions(x));

		report.x = ko.observable(x.x);
		report.y = ko.observable(x.y);
		report.width = ko.observable(x.width);
		report.height = ko.observable(x.height);
		report.panelStyle = 'panel-' + (i == 0 ? 'default' : (i == 1 ? 'info' : (i == 2 ? 'warning' : 'danger')));
		
		report.adminMode(self.adminMode());
		var reportId = x.reportId || x.ReportID || 0;
		var accessMatch = _.find(self.savedReports || [], { reportId: reportId }) || { canEdit: false };
		report.canEdit = reportId === 0 || accessMatch.canEdit === true;
		report.CanEdit(report.canEdit || self.adminMode());
		report.showFlyFilters = ko.observable(false);
		report.toggleFlyFilters = function () {
			report.showFlyFilters(!report.showFlyFilters());
		};

		report.ensureReportData = function () {
			var promises = [];
			if (self.tables.length === 0) {
				promises.push(report.loadTables().done(function (x) {
					if (x.d) x = x.d;
					self.tables = x;
				}));
			}
			if (self.procs.length === 0) {
				promises.push(report.loadProcs().done(function (x) {
					if (x.d) x = x.d;
					self.procs = x;
				}));
			}
			if (self.folders.length === 0) {
				promises.push(report.loadFolders().done(function (x) {
					if (x.d) x = x.d;
					self.folders = x.sort(function (a, b) { return (a.FolderPath || a.FolderName).localeCompare(b.FolderPath || b.FolderName); });
				}));
			}
			return $.when.apply($, promises);
		};

		// the designer edits the report's filters; put the user's back on close
		report.loadForEdit = function () {
			report.panels.openPanel('');
			var editReportFilters = report.userIdForFilter && report.usingUserFilters() !== false && report.ReportID();
			if (!editReportFilters) return report.ensureReportData();
			var $designer = $('#modal-reportbuilder');
			$designer.off('hidden.bs.modal.userFilters').on('hidden.bs.modal.userFilters', function (e) {
				if (e.target !== this) return;
				$designer.off('hidden.bs.modal.userFilters');
				report.LoadReport(report.ReportID(), true, '', true).then(function () {
					applyFlyFilters(report);
					return report.RunReport(false, true, true);
				});
			});
			return $.when(report.ensureReportData(), report.LoadReport(report.ReportID(), true, '', true, undefined, true));
		};

		report.editReportAi = function () {
			report.loadForEdit().done(function () {
				report.Tables(self.tables);
				report.Procs(self.procs);
				report.Folders(self.folders);
				report.SavedReports(self.savedReports || []);
				report.allFolders = self.folders;
				report.SaveReport(true);
				self.selectedReport(report);
				if (options.reportWizard) options.reportWizard.data('report-id', report.ReportID() || 0);
				report.activeDesign(true);

				setTimeout(function () {
					var reportModel = new bootstrap.Modal(document.getElementById('modal-reportbuilder'));
					reportModel.show();
					if ($.unblockUI) {
						$.unblockUI();
					}
				}, 500);
			});
		}

		report.openReport = function () {
			if (!report.CanEdit()) {
				toastr.error('No access to edit report');
				return;
			}
			report.loadForEdit().done(function () {
				report.Tables(self.tables);
				report.Procs(self.procs);
				report.Folders(self.folders);
				report.SavedReports(self.savedReports || []);
				report.allFolders = self.folders;
				report.SaveReport(true);
				self.selectedReport(report);
				if (options.reportWizard) options.reportWizard.data('report-id', report.ReportID() || 0);

				setTimeout(function () {
					var reportModel = new bootstrap.Modal(document.getElementById('modal-reportbuilder'));
					reportModel.show();
					if ($.unblockUI) {
						$.unblockUI();
					}
				}, 1000);
			});
		};
		report.loadPdfModel = function () {
			self.selectedReport(report);
			$('#pdfOptionsModal').modal('show');
		}
		report.loadWordModel = function () {
			self.selectedReport(report);
			$('#wordOptionsModal').modal('show');
		}
		report.RefreshReport = function (reportId) {
			report.LoadReport(reportId, true, '');
		};
		report.ChartDrillDownData.subscribe(function (e) {
			self.ChartDrillDownData(e);
		});
		report.getCode = function () {
			self.ReportResult().ReportSql(report.ReportResult().ReportSql());
		}

		return report;
	}

	self.newReport = function () {
		if (hasNewReportWidget()) {
			toastr.error('You already have a new report in progress. Please save or remove it before adding another.');
			return;
		}
		var report = buildReport({
			x: 0, y: 0, width: 6, height: 6, reportId: 0
		}, 0);
		self.reports.push(report);
		refreshGrid(self.reports(), false);
		report.openReport();
	}

	self.cancelNewReport = function (report) {
		if (report && !report.ReportID()) {
			self.reports.remove(report);
			removeNewReportWidget();
			refreshGrid(self.reports(), false);
			self.RefreshAllReports();
		}
	};

	$('#modal-reportbuilder').on('hidden.bs.modal', function () {
		var report = self.selectedReport();
		if (report && !report.ReportID()) {
			self.cancelNewReport(report);
		}
	});

	$('#modal-reportbuilder').on('shown.bs.modal', function () {
		var report = self.selectedReport();
		if (report && report.initChartTooltips) {
			report.initChartTooltips(document.getElementById('modal-reportbuilder'));
		}
	});

	// AI Assist is hidden until a later release
	self.hasAiConfigured = function () { return false; };
	self.aiAssistantEnabled = ko.observable(false);
	self.aiAssistantMessages = ko.observableArray([]);
	self.aiAssistantLoading = ko.observable(false);
	self.aiAssistantInput = ko.observable('');
	self.aiStatus = ko.observable('');
	self.aiDashboardApplied = ko.observable(false);
	self.aiConversationHistory = [];
	self.aiTables = ko.observableArray([]);

	var allReportEntries = function () { return _.flatMap(self.reportsAndFolders(), function (f) { return f.reports; }); };
	var selectedReportEntries = function () { return _.filter(allReportEntries(), function (r) { return r.selected(); }); };

	var loadAiTables = function () {
		if (self.tables.length) { self.aiTables(self.tables); return $.when(); }
		return ajaxcall({
			url: options.apiUrl,
			data: { method: "/ReportApi/GetTables", model: JSON.stringify({ adminMode: self.adminMode(), includeColumns: true }) },
			noBlocking: true
		}).done(function (x) {
			if (x.d) x = x.d;
			if (x.result) x = x.result;
			self.tables = _.sortBy(x, 'tableName');
			self.aiTables(self.tables);
		});
	};
	self.aiAssistantEnabled.subscribe(function (on) { if (on) loadAiTables(); });

	self.aiFocusTable = ko.pureComputed(function () {
		return aiBestTable(self.aiTables());
	});
	self.aiQuickPrompts = ko.pureComputed(function () {
		var s = self.aiFocusTable();
		var prompts = [];
		if (s && s.table) {
			var t = s.table;
			prompts.push({ icon: 'fa-dashboard', label: t + ' dashboard', prompt: 'Build a dashboard for ' + t + ' with KPIs for the key totals'
				+ (s.number && s.category ? ', ' + s.number + ' by ' + s.category : '') + (s.number && s.date ? ' and ' + s.number + ' over time' : '') });
			if (s.number) prompts.push({ icon: 'fa-tachometer', label: 'KPI widgets', prompt: 'Add KPI widgets for total ' + s.number + ' and the count of ' + t });
			if (s.number && s.date) prompts.push({ icon: 'fa-line-chart', label: s.number + ' trend', prompt: 'Add a line chart of total ' + s.number + ' by month using ' + s.date + ' from the ' + t + ' table' });
			else if (s.category) prompts.push({ icon: 'fa-pie-chart', label: t + ' by ' + s.category, prompt: 'Add a pie chart of the count of ' + t + ' by ' + s.category });
		} else {
			prompts.push({ icon: 'fa-dashboard', label: 'Overview dashboard', prompt: 'Build an overview dashboard with KPIs and charts for my main data' });
		}
		if (allReportEntries().length) prompts.push({ icon: 'fa-th-large', label: 'Use my reports', prompt: 'Pick the saved reports that make a good ' + (s && s.table ? s.table + ' ' : '') + 'dashboard' });
		return prompts.slice(0, 4);
	});
	self.aiFollowUpPrompts = ko.pureComputed(function () {
		var s = self.aiFocusTable() || {};
		var prompts = [{ label: '+ KPI', prompt: 'Add one more KPI widget' + (s.number ? ' for the average ' + s.number : '') }];
		if (s.category && s.number) prompts.push({ label: '+ Top 10', prompt: 'Add a bar chart of the top 10 ' + s.category + ' by ' + s.number });
		prompts.push({ label: 'Name it', prompt: 'Suggest a name and description for this dashboard' });
		return prompts;
	});
	self.runAiPrompt = function (p) {
		self.aiAssistantInput(p.prompt);
		self.sendAiAssistantMessage();
	};
	self.clearAiAssistant = function () {
		self.aiAssistantMessages([]);
		self.aiConversationHistory = [];
		self.aiDashboardApplied(false);
		if (self.aiDraftWidgets) self.aiDraftWidgets([]);
	};
	self.aiAssistantMessages.subscribe(function () {
		setTimeout(function () {
			var el = document.querySelector('.dash-ai-messages');
			if (el) el.scrollTop = el.scrollHeight;
		}, 50);
	});

	var aiSay = function (text) {
		self.aiAssistantMessages.push({ role: 'assistant', content: text });
		self.aiConversationHistory.push({ role: 'assistant', content: text });
	};

	self.sendAiAssistantMessage = function () {
		var msg = (self.aiAssistantInput() || '').trim();
		if (!msg || self.aiAssistantLoading()) return;

		self.aiAssistantMessages.push({ role: 'user', content: msg });
		self.aiConversationHistory.push({ role: 'user', content: msg });
		self.aiAssistantInput('');
		self.aiAssistantLoading(true);

		var current = {
			name: self.dashboard.Name() || '',
			description: self.dashboard.Description() || '',
			reports: _.map(selectedReportEntries(), function (r) { return { id: r.reportId, name: r.reportName, type: r.reportType }; }),
			newWidgets: _.map(_.filter(self.aiDraftWidgets(), function (d) { return d.selected(); }), function (d) { return { name: d.name, type: d.reportType }; })
		};
		var available = _.map(allReportEntries(), function (r) {
			return { id: r.reportId, name: r.reportName, description: r.reportDescription || '', type: r.reportType || '' };
		});

		ajaxcall({
			url: options.apiUrl.replace('CallReportApi', 'CallPostReportApi'),
			type: 'POST',
			data: JSON.stringify({
				method: "/ReportApi/RunAiDashboardAssistant",
				model: JSON.stringify({
					userMessage: msg,
					conversationHistory: JSON.stringify(self.aiConversationHistory),
					currentDashboardJson: JSON.stringify(current),
					availableReportsJson: JSON.stringify(available)
				})
			}),
			noBlocking: true
		}).done(function (result) {
			if (result && result.d) result = result.d;
			if (result && result.result) result = result.result;
			if (!result || result.success === false) {
				aiSay((result && result.message) || 'Error processing request.');
				self.aiAssistantLoading(false);
				return;
			}
			aiSay(result.message || 'Done.');
			var actions = result.actions;
			if (typeof actions === 'string') { try { actions = JSON.parse(actions); } catch (e) { actions = null; } }
			if (!actions) { self.aiAssistantLoading(false); return; }
			self.applyAiDashboardActions(actions).always(function () {
				self.aiStatus('');
				self.aiAssistantLoading(false);
			});
		}).fail(function (xhr) {
			var errMsg = 'AI request failed';
			try {
				var resp = typeof xhr.responseJSON === 'object' ? xhr.responseJSON : JSON.parse(xhr.responseText);
				if (resp && (resp.message || resp.result)) errMsg = resp.message || resp.result;
			} catch (e) { }
			aiSay('Error: ' + errMsg);
			self.aiAssistantLoading(false);
		});
	};

	self.aiDraftWidgets = ko.observableArray([]);
	var draftCount = 0;

	var createAiWidget = function (widget) {
		var d = $.Deferred();
		var key = 'draft-' + (++draftCount);
		var r = new reportViewModel(reportOptions({ reportId: 0 }, { dashboardId: 0, skipDraw: false, chartContainer: '[data-preview-id="' + key + '"]' }));
		r.adminMode(self.adminMode());
		r.Tables(self.tables);
		r.createNewReport();
		r.ReportMode('dashboard');
		r.SaveReport(false);
		r.previewKey = key;
		r.previewPos = ko.observable({ x: 0, y: 0, w: 6, h: 6 });

		r.applyAiActions(_.extend({}, widget, { clearExisting: true }), { noRun: true }).done(function () {
			if (!r.SelectedFields().length) { d.reject('none of its fields were found'); return; }
			r.ReportResult().ReportData.subscribe(function (data) { if (data) setTimeout(r.DrawChart, 300); });
			r.RunReport(false, true, true);
			var type = widget.reportType || 'List';
			d.resolve({
				key: key,
				vm: r,
				name: widget.reportName || 'Widget',
				description: widget.reportDescription || '',
				reportType: type,
				icon: type === 'Single' ? 'fa-tachometer' : type === 'Line' ? 'fa-line-chart' : type === 'Pie' ? 'fa-pie-chart' : type === 'List' ? 'fa-file' : 'fa-bar-chart',
				selected: ko.observable(true),
				savedId: 0
			});
		}).fail(function (e) { d.reject((e && e.message) || 'it could not be built'); });

		return d.promise();
	};

	var createAiWidgets = function (widgets) {
		var created = [], failed = [], i = 0, done = $.Deferred();
		var next = function () {
			if (i >= widgets.length) { done.resolve(created, failed); return; }
			var w = widgets[i++];
			self.aiStatus('Building ' + (w.reportName || 'widget') + ' (' + i + ' of ' + widgets.length + ')...');
			createAiWidget(w)
				.done(function (draft) { created.push(draft); })
				.fail(function (why) { failed.push((w.reportName || 'Widget') + ': ' + why); })
				.always(next);
		};
		loadAiTables().always(next);
		return done.promise();
	};

	var saveAiDraft = function (draft) {
		var d = $.Deferred(), r = draft.vm;
		if (draft.savedId) return d.resolve(draft.savedId).promise();
		r.SaveReport(true);
		var sub = r.ReportID.subscribe(function (id) {
			if (id > 0) { clearTimeout(timer); sub.dispose(); draft.savedId = id; d.resolve(id); }
		});
		var timer = setTimeout(function () { sub.dispose(); d.reject(draft.name + ' did not save'); }, 45000);
		var run = r.RunReport(true, true);
		if (!run) { clearTimeout(timer); sub.dispose(); d.reject(draft.name + ' could not be saved'); return d.promise(); }
		run.done(function (isValid) {
			if (isValid === false) { clearTimeout(timer); sub.dispose(); d.reject(draft.name + ': its tables do not join'); }
		});
		return d.promise();
	};
	var saveAiDrafts = function (drafts) {
		var ids = [], i = 0, done = $.Deferred();
		var next = function () {
			if (i >= drafts.length) { done.resolve(ids); return; }
			saveAiDraft(drafts[i++]).done(function (id) { ids.push(id); next(); }).fail(function (why) { done.reject(why); });
		};
		next();
		return done.promise();
	};

	self.applyAiDashboardActions = function (actions) {
		if (actions.dashboardName) self.dashboard.Name(actions.dashboardName);
		if (actions.dashboardDescription) self.dashboard.Description(actions.dashboardDescription);

		var entries = allReportEntries();
		var find = function (id) { return _.find(entries, function (r) { return r.reportId == id; }); };
		_.forEach(actions.removeReportIds || [], function (id) { var r = find(id); if (r) r.selected(false); });
		_.forEach(actions.addReportIds || [], function (id) { var r = find(id); if (r) r.selected(true); });
		self.aiDashboardApplied(true);

		var widgets = _.filter(actions.newWidgets || [], function (w) { return w && w.fields && w.fields.length; });
		if (!widgets.length) return $.when();

		return createAiWidgets(widgets).done(function (created, failed) {
			if (created.length) {
				_.forEach(created, function (draft) { self.aiDraftWidgets.push(draft); });
				aiSay('Added ' + created.length + ' new ' + (created.length === 1 ? 'widget' : 'widgets') + ': ' + _.map(created, 'name').join(', ')
					+ '. They are saved as reports when you save the dashboard.');
			}
			if (failed.length) aiSay('Could not build: ' + failed.join('; '));
		});
	};

	self.dashLivePreview = ko.observable(false);
	self.previewWidgets = ko.observableArray([]);
	var previewCache = {};

	var savedLayout = function () {
		var placed = {};
		if (!self.dashboard.Id() || self.dashboard.Id() !== self.currentDashboard().id) return placed;
		var grid = document.querySelector('.grid-stack:not(.dash-preview-grid)');
		_.forEach(grid && grid.gridstack ? grid.gridstack.engine.nodes : [], function (n) {
			if (n.el && n.el.getAttribute('data-type') === 'report') placed[n.el.getAttribute('gs-id')] = { x: n.x, y: n.y, w: n.w, h: n.h };
		});
		if (!_.size(placed)) {
			_.forEach(self.reports(), function (r) {
				placed[r.ReportID()] = { x: ko.unwrap(r.x) || 0, y: ko.unwrap(r.y) || 0, w: ko.unwrap(r.width) || 6, h: ko.unwrap(r.height) || 6 };
			});
		}
		return placed;
	};

	var previewLayout = {};
	var previewGrid = null;

	// lay out at the dashboard's width, then scale down to fit
	var scalePreview = function () {
		var el = document.querySelector('#dash-live-preview .grid-stack');
		var holder = el && el.parentElement;
		if (!holder) return;
		var dashGrid = document.querySelector('.grid-stack:not(.dash-preview-grid)');
		var fullWidth = Math.max((dashGrid && dashGrid.offsetWidth) || 0, window.innerWidth - 40, 900);
		var scale = Math.min(1, holder.clientWidth / fullWidth);
		el.style.width = fullWidth + 'px';
		el.style.transform = 'scale(' + scale + ')';
		el.style.transformOrigin = '0 0';
		holder.style.height = Math.ceil(el.offsetHeight * scale) + 'px';
	};
	$(window).on('resize', _.debounce(scalePreview, 200));

	var initPreviewGrid = function () {
		var el = document.querySelector('#dash-live-preview .grid-stack');
		if (!el || typeof GridStack === 'undefined') return;
		if (window.ResizeObserver && el.parentElement && !el.parentElement._drScaleObserver) {
			el.parentElement._drScaleObserver = new ResizeObserver(_.debounce(scalePreview, 100));
			el.parentElement._drScaleObserver.observe(el.parentElement);
		}
		if (!previewGrid || previewGrid.el !== el) {
			previewGrid = GridStack.init({ column: 12, cellHeight: 60, margin: 10, resizable: { handles: 'se, sw, ne, nw, n, e, s, w' } }, el);
			previewGrid.on('change', function (event, items) {
				_.forEach(items, function (n) {
					previewLayout[n.el.getAttribute('data-preview-id')] = { x: n.x, y: n.y, w: n.w, h: n.h };
				});
				scalePreview();
			});
			previewGrid.on('resizestop', function (event, item) {
				var r = _.find(self.previewWidgets(), function (x) { return x.previewKey === item.getAttribute('data-preview-id'); });
				if (r) r.DrawChart();
			});
		}
		scalePreview();
		previewGrid.batchUpdate();
		previewGrid.removeAll(false);
		_.forEach(el.querySelectorAll('.grid-stack-item'), function (item) { previewGrid.makeWidget(item); });
		previewGrid.batchUpdate(false);
		scalePreview();
	};

	var refreshPreview = _.debounce(function () {
		if (!self.dashLivePreview() || !$('#add-dashboard-modal').hasClass('show')) return;
		var placed = savedLayout();
		_.forEach(previewLayout, function (p, key) { if (key.indexOf('report-') === 0) placed[key.substring(7)] = p; });
		var rowY = _.max(_.map(placed, function (p) { return p.y + p.h; })) || 0, cursorX = 0, rowH = 0;
		var nextSpot = function (reportType) {
			var kpi = reportType === 'Single';
			var w = kpi ? 3 : 6, h = kpi ? 4 : 8;
			if (cursorX + w > 12) { cursorX = 0; rowY += rowH; rowH = 0; }
			var spot = { x: cursorX, y: rowY, w: w, h: h };
			cursorX += w;
			rowH = Math.max(rowH, h);
			return spot;
		};
		var list = _.map(selectedReportEntries(), function (entry) {
			var p = placed[entry.reportId] || nextSpot(entry.reportType);
			var r = previewCache[entry.reportId];
			if (!r) {
				r = new reportViewModel(reportOptions({ reportId: entry.reportId }, { dashboardId: 0, skipDraw: false, chartContainer: '#dash-live-preview' }));
				r.adminMode(self.adminMode());
				previewCache[entry.reportId] = r;
				r.ReportResult().ReportData.subscribe(function (data) { if (data) setTimeout(r.DrawChart, 300); });
				r.LoadReport(entry.reportId, true, '', true, false).then(function () { return r.RunReport(false, true, true); });
				r.previewPos = ko.observable(p);
				r.previewKey = 'report-' + entry.reportId;
			}
			r.previewPos(p);
			return r;
		});
		_.forEach(_.filter(self.aiDraftWidgets(), function (d) { return d.selected(); }), function (draft) {
			draft.vm.previewPos(previewLayout[draft.key] || nextSpot(draft.reportType));
			list.push(draft.vm);
		});
		list =_.sortBy(list, function (r) { var p = r.previewPos(); return p.y * 100 + p.x; });
		self.previewWidgets(list);
		setTimeout(function () {
			initPreviewGrid();
			setTimeout(function () { _.forEach(list, function (r) { r.DrawChart(); }); }, 300);
		}, 100);
	}, 400);

	var savePreviewLayout = function (dashboardId) {
		if (!previewGrid || !dashboardId) return $.when();
		var calls = [];
		_.forEach(previewGrid.engine.nodes, function (n) {
			var key = n.el.getAttribute('data-preview-id') || '';
			var draft = _.find(self.aiDraftWidgets(), function (d) { return d.key === key; });
			var reportId = draft ? draft.savedId : parseInt(key.replace('report-', ''));
			var p = { x: n.x, y: n.y, w: n.w, h: n.h };
			if (!reportId) return;
			calls.push(ajaxcall({
				url: options.apiUrl.replace('CallReportApi', 'CallPostReportApi'),
				type: 'POST',
				noBlocking: true,
				data: JSON.stringify({
					method: '/ReportApi/UpdateDashboardReportPosition',
					model: JSON.stringify({
						x: p.x, y: p.y, width: p.w, height: p.h,
						dashboardId: dashboardId,
						reportId: reportId,
						widgetSettings: JSON.stringify(self.buildWidgetSettings({ id: reportId, w: p.w, h: p.h })),
						adminMode: self.adminMode()
					})
				})
			}));
		});
		return $.when.apply($, calls);
	};
	self.dashLivePreview.subscribe(refreshPreview);
	self.selectedReportCount.subscribe(refreshPreview);
	self.reportsAndFolders.subscribe(refreshPreview);
	ko.computed(function () { return _.map(self.aiDraftWidgets(), function (d) { return d.selected(); }); }).subscribe(refreshPreview);
	$('#add-dashboard-modal').on('shown.bs.modal', refreshPreview);
	$('#add-dashboard-modal').on('hidden.bs.modal', function () {
		self.previewWidgets([]);
		previewCache = {};
		previewLayout = {};
		if (previewGrid) { previewGrid.destroy(false); previewGrid = null; }
	});

	self.loadDashboardReports = function (reports, skipGridRefresh) {
		self.reports([]);
		var allreports = [];
		var promises = [];
		var i = 0;

		reports = _.orderBy(reports, ['y', 'x']);

		_.forEach(reports, function (x) {
			var report = buildReport(x, i);
			i = i == 3 ? 0 : i + 1;
			allreports.push(report);
			promises.push(report.LoadReport(x.reportId, true, '', true, false).then(function () {
				return report.RunReport(false, true, true);
			}));
		});

		self.reports(allreports);
		$.when.apply($, promises).done(function () {
			setTimeout(function () {
				self.FlyFilters([]);
				_.forEach(self.reports(), function (report) {
					_.forEach(report.FilterGroups(), function (fg) {
						_.forEach(fg.Filters(), function (f) {
							if (f.IsFilterOnFly
								//&& f.Field().fieldType == 'DateTime'
								&& _.filter(self.FlyFilters(), function (x) { return (f.Field().fieldId == x.Field().fieldId) || (f.Field().hasForeignKey && x.Field().hasForeignKey && f.Field().foreignTable == x.Field().foreignTable && f.Field().foreignKey == x.Field().foreignKey); }).length == 0
							) {
								var filter = {
									AndOr: ko.observable(' AND '),
									Field: ko.observable(f.Field()),
									Operator: ko.observable(f.Operator()),
									Value: ko.observable(f.Value()),
									Value2: ko.observable(f.Value2()),
									ValueIn: ko.observable(f.ValueIn()),
									ParentIn: ko.observable(f.ParentIn()),
									LookupList: ko.observable(f.LookupList()),
									Apply: ko.observable(true),
									IsFilterOnFly: true,
									showParentFilter: ko.observable(f.showParentFilter()),
									fmtValue: ko.observable(f.Value()),
									fmtValue2: ko.observable(f.Value2()),
									Valuetime: ko.observable(f.Valuetime()),
									Valuetime2: ko.observable(f.Valuetime2()),
								};
								drFlyPill(filter, self);
								drClearValueOnOperatorChange(filter);
								self.FlyFilters.push(filter);

								if (f.Field().hasForeignKey) {
									f.LookupList.subscribe(function (x) {
										filter.LookupList(x);
										filter.Value(f.Value());
										filter.Value2(f.Value2());
										filter.ValueIn(f.ValueIn());
									});
								}
							}
						});
					});
				});

				refreshGrid(reports, skipGridRefresh);

				setTimeout(function () {
					self.drawChart();
				}, 100);

			}, 1000);
		});
	}

	var adminMode = false;
	if (localStorage.length > 0) adminMode = localStorage.getItem('reportAdminMode');

	if (adminMode === 'true') {
		self.adminMode(true);
	}

	self.buildWidgetSettings = function (item) {
		const settings = {
			WidgetId: item.id,
			gridChartHeight: item.h || item.height,
			gridChartWidth: item.w || item.width,
			expandedChartHeight: item.h || item.height,
			expandedChartWidth: item.w || item.width,
			Widget: null
		};
		const sep = self.lineSeparators().find(s => s.id === item.id);
		if (sep) {
			settings.Widget = {
				type: 'separator',
				color: ko.unwrap(sep.color),
				thickness: ko.unwrap(sep.thickness)
			};
			return settings;
		}
		const text = self.textWidgets()?.find(t => t.id === item.id);
		if (text) {
			settings.Widget = {
				type: 'text',
				text: ko.unwrap(text.text),
				backColor: ko.unwrap(text.backColor) || undefined,
				border: ko.unwrap(text.border) || undefined,
				borderColor: ko.unwrap(text.borderColor) || undefined
			};
			return settings;
		}
		return settings;
	};

	self.updatePosition = function (item) {
		if (!item || !item.id || self.skipGridRefresh || item.id === 'undefined' || !self.arrangeDashboard()) return;
		const isWidget = item.type !== 'report';
		const reportId = isWidget ? 0 : parseInt(item.id);
		const widgetSettings = self.buildWidgetSettings(item);
		const position = { x: item.x, y: item.y, width: item.w || item.width, height: item.h || item.height };
		const report = isWidget ? null : _.find(self.reports(), function (r) { return r.ReportID() == reportId; });
		if (report) {
			_.forEach(position, function (value, key) { report[key](value); });
		} else {
			_.assign(_.find(self.lineSeparators().concat(self.textWidgets()), { id: item.id }), position);
		}
		ajaxcall({
			url: options.apiUrl.replace('CallReportApi', 'CallPostReportApi'),
			noBlocking: true,
			type: 'POST',
			data: JSON.stringify({
				method: '/ReportApi/UpdateDashboardReportPosition',
				model: JSON.stringify({
					x: item.x,
					y: item.y,
					width: item.w || item.width,
					height: item.h || item.height,
					dashboardId: self.currentDashboard().id,
					reportId: reportId,
					widgetSettings: JSON.stringify(widgetSettings),
					adminMode: self.adminMode()
				})
			})
		});
	};
	self.deleteDashboardWidget = function (widgetId) {
		if (!widgetId) return $.Deferred().reject();
		return ajaxcall({
			url: options.apiUrl,
			noBlocking: true,
			data: {
				method: '/ReportApi/DeleteDashboardWidget',
				model: JSON.stringify({
					dashboardId: self.currentDashboard().id,
					widgetId: widgetId,
					adminMode: self.adminMode()
				})
			}
		});
	};
	self.addDashboardWidget = function (item) {
		if (!item.id) return $.Deferred().reject();
		const widgetSettings = self.buildWidgetSettings(item);
		return ajaxcall({
			url: options.apiUrl.replace('CallReportApi', 'CallPostReportApi'),
			noBlocking: true,
			type: 'POST',
			data: JSON.stringify({
				method: '/ReportApi/AddDashboardWidget',
				model: JSON.stringify({
					dashboardId: self.currentDashboard().id,
					x: item.x,
					y: item.y,
					width: item.w,
					height: item.h,
					widgetSettings: JSON.stringify(widgetSettings),
					adminMode: self.adminMode()
				})
			})
		});
	};
	self.ExecuteReport = function () {
		self.executingReport = true;
		self.RunReport();
	}
	self.RefreshAllReports = function () {
		self.reports().forEach(x => x.RunReport(false, true, true));
	}

	self.PrintDashboard = function () {
		var grid = document.querySelector('.grid-stack:not(.dash-preview-grid)');
		var width = grid ? grid.offsetWidth : 0;
		var style = document.createElement('style');
		style.textContent = '@media print { @page { size: landscape; }' +
			(width ? ' .grid-stack { width: ' + width + 'px !important; zoom: ' + Math.min(1, 960 / width) + '; }' : '') +
			' * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }' +
			' .grid-stack .fa-ellipsis-v, .grid-stack .fa-expand, .grid-stack .fa-compress, .grid-stack .dr-header-edit, .grid-stack .dr-band-edit, .grid-stack .dropdown-menu, .grid-stack td > a > .fa-plus, .grid-stack td > a > .fa-minus { display: none !important; } }';
		document.head.appendChild(style);
		window.addEventListener('afterprint', function () { style.remove(); }, { once: true });
		window.print();
	};
	self.onWidgetChange = function (data) {
		if (!data || !data.id) return;
		const grid = document.querySelector('.grid-stack:not(.dash-preview-grid)')?.gridstack;
		self.updatePosition(_.find(grid?.engine.nodes, { id: data.id }) || data);
	};

	self.addLineSeparator = function (data, isload) {
		data = data || {};
		const widget = {
			id: data.id || WidgetUniqueId('sep'),
			color: ko.observable(data?.color || '#999'),
			thickness: ko.observable(data?.thickness || 2),
			x: data.x || 0,
			y: data.y || 0,
			width: data.width || 12,
			height: data.height || 1,
			deleteSeparator: function () {
				const itemId = this.id;
				self.deleteDashboardWidget(itemId).done(function () {
					self.lineSeparators.remove(function (s) {
						return s.id === itemId;
					});
					refreshGrid(self.reports(), false);
					setTimeout(function () { self.drawChart(); }, 100);
				});
			}
		};
		self.lineSeparators.push(widget);
		if (isload !== true) {
			self.addDashboardWidget({ id: widget.id, x: widget.x, y: widget.y, w: widget.width, h: widget.height, });
			setTimeout(function () { self.drawChart(); }, 100);
		}
		refreshGrid(self.reports(), false);
	};
	self.addTextWidget = function (data, isload) {
		data = data || {};
		const widget = {
			id: data.id || WidgetUniqueId('text'),
			text: ko.observable(data.text || encodeURIComponent('<p>Enter text...</p>')),
			backColor: ko.observable(data.backColor || ''),
			border: ko.observable(data.border || 'none'),
			borderColor: ko.observable(data.borderColor || ''),
			borderCss: function () {
				var width = this.border() === 'thick' ? '2px' : this.border() === 'thin' ? '1px' : '';
				return width ? width + ' solid ' + (this.borderColor() || '#6c757d') : '';
			},
			x: data.x || 0,
			y: data.y || 0,
			width: data.width || 4,
			height: data.height || 1,
			deleteText: function () {
				const itemId = this.id;
				bootbox.confirm("Are you sure you would like to delete this Text?", function (r) {
					if (!r) return;
					self.deleteDashboardWidget(itemId).done(function () {
						self.textWidgets.remove(function (s) {
							return s.id === itemId;
						});
						refreshGrid(self.reports(), false);
						setTimeout(function () { self.drawChart(); }, 100);
					});
				});
			}
		}
		self.textWidgets.push(widget);
		if (isload !== true) {
			self.addDashboardWidget({ id: widget.id, x: widget.x, y: widget.y, w: widget.width, h: widget.height, });
			setTimeout(function () { self.drawChart(); }, 100);
		}
		refreshGrid(self.reports(), false);
	};

	self.dashboardItems = ko.computed(function () {
		const items = [];
		self.reports().forEach(r => {
			items.push(Object.assign({}, r, { type: 'report' }));
		});
		self.lineSeparators().forEach(s => {
			items.push(Object.assign({}, s, { type: 'separator' }));
		});
		self.textWidgets().forEach(t => {
			items.push(Object.assign({}, t, { type: 'text' }));
		});
		items.sort(function (a, b) {
			if (a.y !== b.y) return a.y - b.y; 
			return a.x - b.x;                  
		});
		return items;
	});
	self.dashboardItems.subscribe(clearDashboardGrid, null, 'beforeChange');
	self.currentTextWidget = ko.observable(null);
	// fill and border chosen in the text dialog, applied on Save
	self.textStyle = { backColor: ko.observable(''), border: ko.observable('none'), borderColor: ko.observable('') };
	var setTextStyle = function (item) {
		self.textStyle.backColor(item ? item.backColor() : '');
		self.textStyle.border(item ? item.border() : 'none');
		self.textStyle.borderColor(item ? item.borderColor() : '');
	};
	self.textModalMode = ko.observable('add'); // add | edit
	self.textModalTitle = ko.observable('Add Text');
	self.openAddTextModal = function () {
		self.textModalMode('add');
		self.textModalTitle('Add Text');
		self.currentTextWidget(null);
		setTextStyle(null);
		$('#textEditor').summernote({
			height: 200
		});
		const decoded = decodeURIComponent('<p>Enter Text Here</p>');
		$('#textEditor').summernote('code', decoded);
		$('#textWidgetModal').modal('show');
	};
	self.openTextEditor = function (item) {
		self.textModalMode('edit');
		self.textModalTitle('Edit Text');
		self.currentTextWidget(item);
		setTextStyle(item);
		$('#textEditor').summernote({
			height: 200
		});
		const decoded = decodeURIComponent(item.text() || '');
		$('#textEditor').summernote('code', decoded);
		$('#textWidgetModal').modal('show');
	};
	self.saveTextWidget = function () {
		const html = $('#textEditor').summernote('code');
		if (!html || html === '<p><br></p>') {
			$('#textWidgetModal').modal('hide');
			return;
		}
		const encoded = encodeURIComponent(html);
		var style = { backColor: self.textStyle.backColor(), border: self.textStyle.border(), borderColor: self.textStyle.borderColor() };
		if (self.textModalMode() === 'add') {
			self.addTextWidget(_.assign({ text: encoded }, style));
		}
		if (self.textModalMode() === 'edit' && self.currentTextWidget()) {
			var current = self.currentTextWidget();
			current.text(encoded);
			current.backColor(style.backColor);
			current.border(style.border);
			current.borderColor(style.borderColor);
			self.onWidgetChange(current);
		}
		$('#textWidgetModal').modal('hide');
	};

	// matrix reports go as the table built on screen; Excel always gets every level with +/- grouping
	var dashboardMatrixModel = function (report, expandAll) {
		if (!report.isMatrix || !report.isMatrix()) return null;
		var model = report.getMatrixExportModel(expandAll);
		return model ? JSON.stringify(model) : null;
	};
	self.ExportAllPdfReportsWithPageOption = function () {
		if (self.dashboard.PdfPage) {
			self.dashboard.PdfPage.download = function () {
				var pageSize = self.dashboard.PdfPage.selectedPageSize();
				var orientation = self.dashboard.PdfPage.selectedPageOrientation();
				self.ExportAllPdfReports(pageSize, orientation);
			}
		}
		$('#exportAllPdfOptionsModal').modal('show');
	}
	self.checkExportAllLimit = function (ext, run) {
		var limit = parseInt(self.appSettings && self.appSettings.exportRowLimit) || 0;
		var total = _.reduce(self.reports(), function (sum, r) { return sum + ((r.pager && r.pager.totalRecords()) || 0); }, 0);
		if (!(limit > 0 && total > limit)) { run(); return; }
		var block = self.appSettings.exportRowLimitMode === 'block';
		var canSchedule = !ko.unwrap(self.appSettings.showScheduling) && self.dashboard.Id() > 0;
		var message = '<p>This dashboard has <b>' + total.toLocaleString() + '</b> rows across its reports, which is over the export limit of <b>' + limit.toLocaleString() + '</b>.</p>'
			+ '<p>Large exports can slow down the database for everyone, so please schedule this dashboard to run once and it will be emailed to you.</p>'
			+ (canSchedule ? '' : '<p class="text-muted small mb-0">Scheduling is turned off in Setup, so this dashboard cannot be scheduled.</p>');
		var buttons = {};
		if (!block) buttons.anyway = { label: 'Export Anyway', className: 'btn-outline-secondary', callback: function () { run(); } };
		buttons.cancel = { label: canSchedule ? 'Cancel' : 'OK', className: canSchedule ? 'btn-secondary' : 'btn-primary' };
		if (canSchedule) buttons.schedule = { label: '<i class="fa fa-clock-o"></i> Schedule Once', className: 'btn-primary', callback: function () { self.openDashboardScheduleModal(ext); } };
		bootbox.dialog({ title: 'Large Export', message: message, buttons: buttons, animate: false, centerVertical: true, className: 'dr-export-dialog' });
	}
	self.ExportAllPdfReports = function (pageSize, pageOrientation) {
		const reports = self.reports();
		const allreports = [];
		_.forEach(reports, function (report) {
			const reportData = report.BuildReportData();
			const pivotData = report.preparePivotData();
			allreports.push({
				reportId: report.ReportID(),
				reportSql: report.currentSql(),
				connectKey: report.currentConnectKey(),
				reportName: report.ReportName(),
				expandAll: report.allExpanded(),
				printUrl: options.printReportUrl,
				clientId: report.clientid || '',
				userId: report.currentUserId || '',
				userRoles: report.currentUserRole || '',
				dataFilters: JSON.stringify(options.dataFilters),
				expandSqls: JSON.stringify(reportData),
				pivotColumn: pivotData.pivotColumn,
				pivotFunction: pivotData.pivotFunction,
				pageSize: pageSize,
				pageOrientation: pageOrientation,
				includeSubTotal: report.IncludeSubTotal(),
				includeColumnTotal: report.IncludeColumnTotal(),
				reportDescription: typeof report.ReportDescription === 'function' ? (report.ReportDescription() || '') : '',
				matrixModel: dashboardMatrixModel(report, false)
			});
		});
		var dashboardName = self.currentDashboard() ? self.currentDashboard().name : 'CombinedReport';
		self.checkExportAllLimit('pdf', function () {
			reports[0]?.sendExport("DownloadAllPdf", {
				reportdata: JSON.stringify(allreports),
				dashboardName: dashboardName,
				defaultDateFormat: (self.appSettings && self.appSettings.defaultDateFormat) || 'United States'
			}, 'pdf', dashboardName);
		});
	}
	self.ExportAllPdfAltReportsWithPageOption = function () {
		if (self.dashboard.PdfPage) {
			self.dashboard.PdfPage.download = function () {
				var pageSize = self.dashboard.PdfPage.selectedPageSize();
				var orientation = self.dashboard.PdfPage.selectedPageOrientation();
				self.ExportAllPdfAltReports(pageSize, orientation);
			}
		}
		$('#exportAllPdfOptionsModal').modal('show');
	}
	self.ExportAllPdfAltReports = function (expand,pageSize, pageOrientation) {
		const reports = self.reports();
		const allreports = [];
		_.forEach(reports, function (report) {
			const reportData = report.BuildReportData();
			const pivotData = report.preparePivotData();
			allreports.push({
				reportId: report.ReportID(),
				reportSql: report.currentSql(),
				connectKey: report.currentConnectKey(),
				reportName: report.ReportName(),
				reportDescription: typeof report.ReportDescription === 'function' ? (report.ReportDescription() || '') : '',
				expandAll: report.allExpanded(),
				printUrl: options.printReportUrl,
				clientId: report.clientid || '',
				userId: report.currentUserId || '',
				userRoles: report.currentUserRole || '',
				dataFilters: JSON.stringify(options.dataFilters),
				expandSqls: JSON.stringify(reportData),
				chartData: report.ChartData() || '',
				columnDetails: report.getColumnDetails(),
				includeSubTotal: report.IncludeSubTotal(),
				pivot: report.ReportType() == 'Pivot',
				pivotColumn: pivotData.pivotColumn,
				pivotFunction: pivotData.pivotFunction,
				pageSize: pageSize,
				pageOrientation: pageOrientation,
				reportType: report.ReportType(),
				matrixModel: dashboardMatrixModel(report, false)
			});
		});
		var dashboardName = self.currentDashboard() ? self.currentDashboard().name : 'CombinedReport';
		self.checkExportAllLimit('pdf', function () {
			reports[0]?.sendExport("DownloadAllPdfAlt", {
				reportdata: JSON.stringify(allreports),
				dashboardName: dashboardName,
				defaultDateFormat: (self.appSettings && self.appSettings.defaultDateFormat) || 'United States'
			}, 'pdf', dashboardName);
		});
	}
	self.ExportAllExpendedPdfAltReportsWithPageOption = function () {
		if (self.dashboard.PdfPage) {
			self.dashboard.PdfPage.download = function () {
				var pageSize = self.dashboard.PdfPage.selectedPageSize();
				var orientation = self.dashboard.PdfPage.selectedPageOrientation();
				self.ExportAllExpendedPdfAltReports(pageSize, orientation);
			}
		}
		$('#exportAllPdfOptionsModal').modal('show');
	}
	self.ExportAllExpendedPdfAltReports = function (pageSize, pageOrientation) {
		const reports = self.reports();
		var expandedReport = _.filter(self.reports(), function (x) { return x.canDrilldown() == true || x.isMatrix() });
		const allreports = [];
		_.forEach(expandedReport, function (report) {
			const reportData = report.BuildReportData();
			const pivotData = report.preparePivotData();
			allreports.push({
				reportId: report.ReportID(),
				reportSql: report.currentSql(),
				connectKey: report.currentConnectKey(),
				reportName: report.ReportName(),
				reportDescription: typeof report.ReportDescription === 'function' ? (report.ReportDescription() || '') : '',
				expandAll: true,
				printUrl: options.printReportUrl,
				clientId: report.clientid || '',
				userId: report.currentUserId || '',
				userRoles: report.currentUserRole || '',
				dataFilters: JSON.stringify(options.dataFilters),
				expandSqls: JSON.stringify(reportData),
				chartData: report.ChartData() || '',
				columnDetails: report.getColumnDetails(),
				includeSubTotal: report.IncludeSubTotal(),
				pivot: report.ReportType() == 'Pivot',
				pivotColumn: pivotData.pivotColumn,
				pivotFunction: pivotData.pivotFunction,
				pageSize: pageSize,
				pageOrientation: pageOrientation,
				reportType: report.ReportType(),
				matrixModel: dashboardMatrixModel(report, true)
			});
		});
		var dashboardName = self.currentDashboard() ? self.currentDashboard().name : 'CombinedReport';
		self.checkExportAllLimit('pdf', function () {
			reports[0]?.sendExport("DownloadAllPdfAlt", {
				reportdata: JSON.stringify(allreports),
				dashboardName: dashboardName
			}, 'pdf', dashboardName);
		});
	}
	self.ExportAllExcelReports = function () {
		const reports = self.reports();
		const allreports = [];
		_.forEach(reports, function (report) {
			const reportData = report.BuildReportData();
			const pivotData = report.preparePivotData();
			allreports.push({
				reportSql: report.currentSql(),
				connectKey: report.currentConnectKey(),
				reportName: report.ReportName(),
				expandAll: false,
				expandSqls: JSON.stringify(reportData),
				chartData: report.ChartData() || '',
				columnDetails: report.getColumnDetails(),
				includeSubTotal: report.IncludeSubTotal(),
				includeColumnTotal: report.IncludeColumnTotal(),
				pivot: report.ReportType() == 'Pivot',
				pivotColumn: pivotData.pivotColumn,
				pivotFunction: pivotData.pivotFunction,
				matrixModel: dashboardMatrixModel(report, true)
			});
		});
		var dashboardName = self.currentDashboard() ? self.currentDashboard().name : 'CombinedReport';
		self.checkExportAllLimit('xlsx', function () {
			reports[0]?.sendExport("DownloadAllExcel", {
				reportdata: JSON.stringify(allreports),
				dashboardName: dashboardName,
				defaultDateFormat: (self.appSettings && self.appSettings.defaultDateFormat) || 'United States'
			}, 'xlsx', dashboardName);
		});
	}
	self.ExportAllExcelExpandedReports = function () {
		const reports = self.reports();
		var expandedReport = _.filter(self.reports(), function (x) { return x.canDrilldown() == true || x.isMatrix() });
		const allreports = [];
		_.forEach(expandedReport, function (report) {
			const reportData = report.BuildReportData();
			reportData.DrillDownRowUsePlaceholders = true;
			const pivotData = report.preparePivotData();
			var hasOnlyAndGroupInDetail = _.find(report.SelectedFields(), function (x) { return x.selectedAggregate() == 'Only in Detail' || x.selectedAggregate() == 'Group in Detail' }) != null;
			var onlyAndGroupInDetailColumnDetails = _.filter(report.SelectedFields(), function (x) { return x.selectedAggregate() === 'Only in Detail' || x.selectedAggregate() == 'Group in Detail'; });
			allreports.push({
				reportSql: report.currentSql(),
				connectKey: report.currentConnectKey(),
				reportName: report.ReportName(),
				expandAll:true,
				expandSqls: JSON.stringify(reportData),
				chartData: report.ChartData() || '',
				columnDetails: report.getColumnDetails(),
				includeSubTotal: report.IncludeSubTotal(),
				pivot: report.ReportType() == 'Pivot',
				pivotColumn: pivotData.pivotColumn,
				pivotFunction: pivotData.pivotFunction,
				onlyAndGroupInColumnDetail: hasOnlyAndGroupInDetail ? JSON.stringify(onlyAndGroupInDetailColumnDetails) : null,
				matrixModel: dashboardMatrixModel(report, true)
			});
		});
		var dashboardName = self.currentDashboard() ? self.currentDashboard().name : 'CombinedReport';
		self.checkExportAllLimit('xlsx', function () {
			reports[0]?.sendExport("DownloadAllExcel", {
				reportdata: JSON.stringify(allreports),
				dashboardName: dashboardName,
				defaultDateFormat: (self.appSettings && self.appSettings.defaultDateFormat) || 'United States'
			}, 'xlsx', dashboardName);
		});
	}
	self.canDrilldown = ko.computed(function () {
		return _.find(self.reports(), function (x) { return x.canDrilldown() == true }) != null;
	});
	self.ExportAllWordReportsWithPageOption = function () {
		if (self.dashboard.WordPage) {
			self.dashboard.WordPage.download = function () {
				var pageSize = self.dashboard.WordPage.selectedPageSize();
				var orientation = self.dashboard.WordPage.selectedPageOrientation();
				self.ExportAllWordReports(pageSize, orientation);
			}
		}
		$('#exportAllWordOptionsModal').modal('show');
	}
	self.ExportAllWordReports = function (pageSize , pageOrientation) {
		const reports = self.reports();
		const allreports = [];
		_.forEach(reports, function (report) {
			const reportData = report.BuildReportData();
			const pivotData = report.preparePivotData();
			allreports.push({
				reportSql: report.currentSql(),
				connectKey: report.currentConnectKey(),
				reportName: report.ReportName(),
				expandAll: false,
				expandSqls: JSON.stringify(reportData),
				chartData: report.ChartData() || '',
				columnDetails: report.getColumnDetails(),
				includeSubTotal: report.IncludeSubTotal(),
				includeColumnTotal: report.IncludeColumnTotal(),
				pivot: report.ReportType() == 'Pivot',
				pivotColumn: pivotData.pivotColumn,
				pivotFunction: pivotData.pivotFunction,
				pageSize: pageSize,
				pageOrientation: pageOrientation,
				reportType: report.ReportType(),
				matrixModel: dashboardMatrixModel(report, false)
			});
		});
		var dashboardName = self.currentDashboard() ? self.currentDashboard().name : 'CombinedReport';
		self.checkExportAllLimit('docx', function () {
			reports[0]?.sendExport("DownloadAllWord", {
				reportdata: JSON.stringify(allreports),
				dashboardName: dashboardName,
				defaultDateFormat: (self.appSettings && self.appSettings.defaultDateFormat) || 'United States'
			}, 'docx', dashboardName);
		});
	}

	// copies the dashboard's filter values into the report's filters
	var applyFlyFilters = function (report) {
		var filterApplied = false;
		_.forEach(self.FlyFilters(), function (combinedFilter) {
			_.forEach(report.FilterGroups(), function (fg) {
				_.forEach(fg.Filters(), function (f) {
					if (f.IsFilterOnFly && combinedFilter.Field().fieldId == f.Field().fieldId
						|| (f.Field().hasForeignKey && combinedFilter.Field().hasForeignKey && f.Field().foreignTable == combinedFilter.Field().foreignTable && f.Field().foreignKey == combinedFilter.Field().foreignKey)
					) {
						f.Operator(combinedFilter.Operator());
						f.Value(combinedFilter.Value());
						f.Value2(combinedFilter.Value2());
						f.ValueIn(combinedFilter.ValueIn());
						f.ParentIn(combinedFilter.ParentIn());
						f.LookupList(combinedFilter.LookupList());

						filterApplied = true;
					}
				});
			});
		});
		return filterApplied;
	};

	self.RunReport = function () {
		_.forEach(self.reports(), function (report) {
			if (applyFlyFilters(report)) {
				report.RunReport(false, false, true);
			}
		});
	}

	self.init = function () {
		return self.loadAppSettings().done(function () {
			self.loadReportLists();
		});
	};

	self.loadReportLists = function () {
		var getReports = function () {
			return ajaxcall({
				url: options.apiUrl,
				data: {
					method: "/ReportApi/GetSavedReports",
					model: JSON.stringify({ adminMode: self.adminMode(), applyClientInAdmin: self.appSettings.useClientIdInAdmin })
				},
				noBlocking: true
			});
		};

		var getFolders = function () {
			return ajaxcall({
				url: options.apiUrl,
				data: {
					method: "/ReportApi/GetFolders",
					model: JSON.stringify({
						adminMode: self.adminMode(),
						applyClientInAdmin: self.appSettings.useClientIdInAdmin
					})
				},
				noBlocking: true
			});
		};

		return $.when(getReports(), getFolders()).done(function (allReports, allFolders) {
		var setup = [];
		if (allFolders[0].d) { allFolders[0] = allFolders[0].d; }
		if (allReports[0].d) { allReports[0] = allReports[0].d; }
		if (allFolders[0].result) { allFolders[0] = allFolders[0].result; }
		if (allReports[0].result) { allReports[0] = allReports[0].result; }

			// full path, so same named sub folders stay distinguishable
			var folderMap = {};
			_.forEach(allFolders[0], function (f) { folderMap[f.Id] = f; });
			var pathNames = function (f) {
				var names = [], cur = f, guard = 0;
				while (cur && guard++ < 20) {
					names.unshift(cur.FolderName);
					cur = cur.ParentFolderId ? folderMap[cur.ParentFolderId] : null;
				}
				return names;
			};

			_.forEach(allFolders[0], function (x) {
				var folderReports = _.filter(allReports[0], { folderId: x.Id });
				var names = pathNames(x);
				setup.push({
					folderId: x.Id,
					folder: names[names.length - 1],
					folderPath: names.join(' › '),
					depth: names.length - 1,
					reports: _.map(folderReports, function (r) {
						return {
							reportId: r.reportId,
							reportName: r.reportName,
							reportDescription: r.reportDescription,
							reportType: r.reportType,
							selected: ko.observable(false)
						};
					})
				});
			});
			self.reportsAndFolders(_.sortBy(setup, 'folderPath'));
			self.savedReports = allReports[0];
		});
	};

	self.adminMode.subscribe(function (newValue) {
		if (localStorage) localStorage.setItem('reportAdminMode', newValue);
		if (typeof event !== "undefined" && event.type === "click") {
			self.init().done(function () {
				self.getDashboards(true);
			})
		}
	});

	self.zoomLevelDashboard = ko.observable(0.9); // Start at 90% actual scale

	self.adjustedZoomDashboard = ko.computed(function () {
		return Math.round((self.zoomLevelDashboard() / 0.9) * 100);
	});

	self.zoomInDashboard = function () {
		if (self.zoomLevelDashboard() < 2) {
			self.zoomLevelDashboard(self.zoomLevelDashboard() + 0.1);
			updateZoomDashboard();
		}
	};

	self.zoomOutDashboard = function () {
		if (self.zoomLevelDashboard() > 0.5) {
			self.zoomLevelDashboard(self.zoomLevelDashboard() - 0.1);
			updateZoomDashboard();
		}
	};

	self.resetZoomDashboard = function () {
		self.zoomLevelDashboard(1); 
		updateZoomDashboard();
	};

	function updateZoomDashboard() {
		document.querySelector('.grid-stack:not(.dash-preview-grid)').style.transform = `scale(${self.zoomLevelDashboard()})`;
		document.querySelector('.grid-stack:not(.dash-preview-grid)').style.transformOrigin = "top center";
		document.documentElement.style.setProperty('--dr-dash-zoom', self.zoomLevelDashboard());
	}

	// Apply initial zoom on page load
	updateZoomDashboard();

	self.gridResponsive = function () {
		const gridEl = document.querySelector('.grid-stack:not(.dash-preview-grid)');
		if (!gridEl) return;
		if (window.innerWidth < 768) {
			gridEl.classList.add('grid-stack-one-column-mode');
		} else {
			gridEl.classList.remove('grid-stack-one-column-mode');
		}
	}
	var eventHandlers = {};
	self.arrangeDashboard.subscribe(function (newValue) {
		const grid = document.querySelector('.grid-stack:not(.dash-preview-grid)')?.gridstack;

		if (!grid) return;

		if (newValue) {
			refreshGrid(self.reports(), false);
			grid.enableMove(true);
			grid.enableResize(true);

			self.reports().forEach(function (report) {
				const parentDiv = document.getElementById('chart_div_' + report.ReportID());
				const chartContainer = parentDiv?.children?.[0]?.children?.[0] || null;

				if (chartContainer) {
					chartContainer.addEventListener('pointerenter', () => {
						chartContainer.style.cursor = 'nwse-resize';
						chartContainer.style.border = '1px dashed black';
						chartContainer.style.boxSizing = 'content-box';
					});

					chartContainer.addEventListener('pointerleave', () => {
						chartContainer.style.cursor = 'default';
						chartContainer.style.border = 'none';
						chartContainer.style.boxSizing = 'border-box';
					});
				}
			});

		} else {
			grid.enableMove(false);
			grid.enableResize(false);

			self.reports().forEach(function (report) {
				const parentDiv = document.getElementById('chart_div_' + report.ReportID());
				const chartContainer = parentDiv?.children?.[0]?.children?.[0] || null;

				if (chartContainer) {
					chartContainer.addEventListener('pointerenter', () => {
						chartContainer.style.cursor = 'default';
						chartContainer.style.border = 'none';
						chartContainer.style.boxSizing = 'border-box';
					});
				}
			});
		}
	});

};