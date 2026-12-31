/// dotnet Report Builder view model v6.0.0
/// License must be purchased for commercial use
/// 2024 (c) www.dotnetreport.com

var auditTrail = function (options) {
	var self = this;
	var records = {};
	self.users = ko.observable([]);

	function record(type, id) {
		var key = type + ':' + id;
		return records[key] || (records[key] = ko.observable(null));
	}
	function line(label, date, by) {
		var d = new Date(date || NaN);
		if (isNaN(d)) return '';
		var user = _.find(self.users(), function (u) { return u && String(u.id) === String(by); });
		return label + ' ' + d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + (by ? ' by ' + ((user && user.text) || by) : '');
	}

	self.set = function (type, id, audit) { if (id && audit) record(type, id)(audit); };
	self.take = function (type, items) {
		_.forEach(items, function (x) {
			self.set(type, x.Id, x.Audit);
			delete x.Audit;
		});
	};
	self.saved = function (type, id, isNew) {
		var current = record(type, id)();
		if (!current && !isNew) return;
		var now = new Date().toISOString(), by = options.model.CurrentUserId || '';
		record(type, id)(_.assign({ Created: now, CreatedBy: by }, isNew ? {} : current, { Modified: now, ModifiedBy: by }));
	};
	self.text = function (type, id) {
		var audit = id ? record(type, id)() : null;
		return audit ? _.filter([line('Created', audit.Created, audit.CreatedBy), line('Last modified', audit.Modified, audit.ModifiedBy)]).join(' \u00b7 ') : '';
	};
};

var manageViewModel = function (options) {
	var self = this;

	self.audit = options.audit = new auditTrail(options);
	self.audit.take('table', options.model.Tables);
	self.audit.take('procedure', options.model.Procedures);
	self.audit.take('function', options.model.Functions);

	self.keys = {
		AccountApiKey: options.model.AccountApiKey,
		DatabaseApiKey: options.model.DatabaseApiKey
	};

	window.currentUserId = options.currentUserId;
	self.apiServiceUrl = options.model.ApiUrl || '';
	self.previewData = ko.observable();
	self.activeTable = ko.observable();
	self.DataConnections = ko.observableArray([]);
	self.Tables = new tablesViewModel(options, self.keys, self.previewData, self.activeTable);
	self.Procedures = new proceduresViewModel(options);
	self.DbConfig = new dbConnectionViewModel(options);
	self.UserAndRolesConfig = {};
	self.Functions = new customFunctionManageModel(options, self.keys);
	self.customFields = new customFieldsModel(options, self.keys, self.Tables);
	self.pager = new pagerViewModel({autoPage: true, pageSize: 10});
	self.pager.totalRecords(self.Tables.model().length);
	self.onlyApi = ko.observable(options.onlyApi);
	self.ChartDrillDownData = null;
	self.activeProcedure = ko.observable();

	self.emailQueries = new function () {
		var q = this;
		var validator = new validation();
		function blank() {
			return { id: ko.observable(0), name: ko.observable(''), description: ko.observable(''), clientId: ko.observable(''), queryType: ko.observable('EmailList'), sqlQuery: ko.observable('') };
		}
		q.queries = ko.observableArray([]);
		q.queryTypes = [
			{ value: 'EmailList', label: 'Subscription recipients' },
			{ value: 'Users', label: 'User list' },
			{ value: 'UserRoles', label: 'User role list' },
			{ value: 'Clients', label: 'Client list' }
		];
		q.typeLabel = function (value) {
			var match = _.find(q.queryTypes, { value: value || 'EmailList' });
			return match ? match.label : (value || '');
		};
		q.current = ko.observable(blank());
		q.loaded = false;

		q.load = function (force) {
			if (q.loaded && !force) return;
			q.loaded = true;
			return ajaxcall({
				url: options.reportsApiUrl,
				data: { method: options.getEmailQueriesUrl, model: JSON.stringify({ includeGlobal: true, queryType: 'EmailList', includeSql: true }) }
			}).done(function (x) {
				if (x.d) x = x.d;
				if (x.result) x = x.result;
				q.queries(x.queries || []);
			});
		};

		q.emailToDisplay = function (item) {
			var id = item ? (item.EmailQueryId || 0) : 0;
			if (!id) return (item && item.EmailTo) || '';
			var match = _.find(q.queries(), { id: id });
			return match ? match.name : 'Email List';
		};

		q.runQuery = function (sql, done) {
			ajaxcall({
				url: options.getPreviewFromSqlUrl,
				type: 'POST',
				data: JSON.stringify({
					value: sql,
					accountKey: self.keys.AccountApiKey,
					dataConnectKey: self.keys.DatabaseApiKey,
					dynamicColumns: false
				})
			}).done(function (result) {
				if (result.d) result = result.d;
				var error = result.Exception || result.errorMessage || (result.HasError ? 'The query returned an error.' : '');
				done(error, result.ReportData);
			}).fail(function () {
				done('Could not reach the server to run the query.', null);
			});
		};

		// Previews what is typed in the modal, so unsaved edits can be checked before saving.
		q.previewCurrentQuery = function () {
			var sql = q.current().sqlQuery();
			if (!sql) { toastr.error('Enter a SQL query first'); return; }
			q.runQuery(sql, function (error, data) {
				if (error) { toastr.error('Query error: ' + error); return; }
				q.showEmails(q.emailsFromResult(data), 'Preview');
			});
		};

		q.emailsFromResult = function (reportData) {
			if (!reportData || !reportData.Columns || !reportData.Rows) return [];
			var idx = 0;
			for (var i = 0; i < reportData.Columns.length; i++) {
				var name = (reportData.Columns[i].ColumnName || '').toLowerCase();
				if (name === 'email') { idx = i; break; }
			}
			var out = [];
			reportData.Rows.forEach(function (r) {
				var v = r.Items && r.Items[idx] ? (r.Items[idx].Value || '') : '';
				v = (v + '').trim();
				if (v && v.indexOf('@') >= 0 && out.indexOf(v) < 0) out.push(v);
			});
			return out;
		};

		q.showEmails = function (emails, title) {
			if (!emails.length) { bootbox.alert('This query returned no email addresses.'); return; }
			var rows = emails.map(function (e) { return '<div>' + $('<div>').text(e).html() + '</div>'; }).join('');
			bootbox.alert({
				title: title + ' - ' + emails.length + ' recipient' + (emails.length === 1 ? '' : 's'),
				message: '<div style="max-height:320px;overflow:auto;">' + rows + '</div>'
			});
		};

		q.previewQuery = function (item) {
			ajaxcall({
				url: options.previewEmailListUrl,
				type: 'GET',
				data: { id: item.id }
			}).done(function (x) {
				if (x.d) x = x.d;
				if (!x || !x.success) { toastr.error((x && x.message) || 'Could not load the Email List'); return; }
				if (!x.total) { bootbox.alert('This Email List returned no email addresses.'); return; }
				var rows = x.emails.map(function (e) { return '<div>' + $('<div>').text(e).html() + '</div>'; }).join('');
				var more = x.total > x.emails.length ? '<div class="text-muted mt-2">Showing ' + x.emails.length + ' of ' + x.total + '</div>' : '';
				bootbox.alert({
					title: item.name + ' - ' + x.total + ' recipient' + (x.total === 1 ? '' : 's'),
					message: '<div style="max-height:320px;overflow:auto;">' + rows + '</div>' + more
				});
			});
		};

		q.addQuery = function () {
			q.current(blank());
			validator.clearForm('#email-query-modal');
			$('#email-query-modal').modal('show');
		};

		q.editQuery = function (item) {
			q.current({
				id: ko.observable(item.id), name: ko.observable(item.name), description: ko.observable(item.description || ''),
				clientId: ko.observable(item.clientId || ''), queryType: ko.observable(item.queryType || 'EmailList'), sqlQuery: ko.observable(item.sqlQuery || '')
			});
			validator.clearForm('#email-query-modal');
			$('#email-query-modal').modal('show');
		};

		q.saveQuery = function () {
			var c = q.current();
			if (!validator.validateForm('#email-query-modal')) return;
			q.runQuery(c.sqlQuery(), function (error) {
				if (error) { toastr.error('Query is not valid and was not saved: ' + error); return; }
				q.persistQuery(c);
			});
		};

		q.persistQuery = function (c) {
			ajaxcall({
				url: options.apiUrl,
				type: 'POST',
				data: JSON.stringify({
					method: options.saveEmailQueryUrl,
					model: JSON.stringify({ id: c.id(), name: c.name(), description: c.description(), queryClientId: c.clientId(), queryType: c.queryType(), sqlQuery: c.sqlQuery() })
				})
			}).done(function (x) {
				if (x.d) x = x.d;
				if (x.result) x = x.result;
				if (x && x.Message) { toastr.error(x.Message); return; }
				toastr.success('Email list saved');
				$('#email-query-modal').modal('hide');
				q.load(true);
			});
		};

		q.deleteQuery = function (item) {
			bootbox.confirm("Are you sure you would like to delete the email list '" + item.name + "'?", function (r) {
				if (!r) return;
				ajaxcall({
					url: options.reportsApiUrl,
					data: { method: options.deleteEmailQueryUrl, model: JSON.stringify({ id: item.id }) }
				}).done(function () {
					toastr.success('Email list deleted');
					q.load(true);
				});
			});
		};
	};
	self.emailQueries.load();

	self.schedules = ko.observableArray([]);
	// Flattened one row per schedule so the table needs no nested foreach in the markup.
	self.scheduleRows = ko.computed(function () {
		var rows = [];
		_.forEach(self.schedules(), function (r) {
			_.forEach(r.Schedules || [], function (item, i) {
				rows.push({
					name: r.Name,
					isDashboard: r.DashboardId !== 0,
					reportId: r.ReportId,
					dashboardId: r.DashboardId,
					isFirst: i === 0,
					item: item
				});
			});
		});
		return rows;
	});
	self.settings = new settingPageViewModel(options);
	// Access editing opens in a modal (same template the report page uses).
	self.accessTarget = ko.observable(null);
	self.accessTargetName = ko.observable('');
	self.openAccessModal = function (item, isFolder) {
		if (!self.manageAccess) { toastr.error('Users and roles are still loading, please try again'); return; }
		if (isFolder) { item.changeFolderAccess(true); } else { item.changeAccess(true); }
		item._isFolder = isFolder;
		self.accessTarget(item);
		self.accessTargetName(isFolder ? item.FolderName : item.reportName);
		$('#setup-access-modal').modal('show');
	};
	self.saveAccessModal = function () {
		var t = self.accessTarget();
		if (!t) return;
		var done = function () {
			$('#setup-access-modal').modal('hide');
			if (t._isFolder) { t.changeFolderAccess(false); } else { t.changeAccess(false); }
		};
		var promise = t._isFolder ? t.saveFolderAccessChanges() : t.saveAccessChanges();
		if (promise && promise.done) { promise.done(done); } else { done(); }
	};

	self.clientIdLabelText = self.settings.clientIdLabel;
	self.clientIdOptions = ko.computed(function () {
		return _.map(self.settings.clientIds() || [], function (c) {
			return (c && typeof c === 'object') ? { id: c.id || '', text: c.text || c.id || '' } : { id: c, text: c };
		});
	});
	self.ReportResult = ko.observable({
		ReportSql: ko.observable()
	});
	self.isDirty = ko.observable(false);
	self.selectedReport = ko.observable(null);
	self.loadFromDatabase = function() {
		bootbox.confirm("Confirm loading all Tables and Views from the database? Note: This action will discard unsaved changes and it may take some time.", function (r) {
			if (r) {
				ajaxcall({ url: options.loadSchemaUrl + '?databaseApiKey=' + self.currentConnectionKey() + '&onlyApi=false' }).done(function (model) {
					self.onlyApi(false);
					self.Tables.refresh(model);
					self.LoadJoins();
					self.LoadCategories();
					self.activeTable(null)
				});
			}
		});
	}

	self.showConfiguredTables = function () {
		bootbox.confirm("Go back to the tables in use? Selections you have not saved will be discarded.", function (r) {
			if (r) {
				self.onlyApi(true);
				self.Tables.usedOnly(false);
				self.refreshAll();
			}
		});
	}

	self.refreshAll = function () {
		var queryParams = Object.fromEntries((new URLSearchParams(window.location.search)).entries());
		return ajaxcall({ url: options.loadSchemaUrl + '?databaseApiKey=' + (queryParams.databaseApiKey || '') + '&onlyApi=' + self.onlyApi() }).done(function (model) {
			self.Tables.refresh(model);
			self.LoadJoins();
			self.LoadCategories();
			self.activeTable(null)
		});
	}

	self.selectTable = function (table) {
		var current = self.activeTable();
		if (!current || current === table || !current.isDirty || !current.isDirty()) {
			self.activeTable(table);
			return;
		}
		bootbox.dialog({
			title: 'Unsaved changes',
			message: 'You have unsaved changes to <b>' + _.escape(current.DisplayName() || current.TableName()) + '</b>. Do you want to save them first?',
			buttons: {
				cancel: { label: 'Cancel', className: 'btn-light border' },
				discard: {
					label: 'Discard', className: 'btn-outline-danger', callback: function () {
						current.discardChanges();
						self.activeTable(table);
					}
				},
				save: {
					label: 'Save Changes', className: 'btn-primary', callback: function () {
						current.saveTable(self.keys.AccountApiKey, self.keys.DatabaseApiKey).then(function (ok) {
							if (ok) self.activeTable(table);
						});
					}
				}
			}
		});
	};

	window.addEventListener('beforeunload', function (e) {
		var t = self.activeTable();
		if ((t && t.isDirty && t.isDirty()) || self.isDirty()) {
			e.preventDefault();
			e.returnValue = '';
		}
	});

	self.activeTable.subscribe(function (newValue) {
		if (newValue && newValue.markClean && newValue.savedState() === null) {
			setTimeout(function () { newValue.markClean(); }, 0);
		}
		if (!newValue) return;
		setTimeout(function () {
			const details = document.getElementById('tableDetails');
			if (details) {
				details.scrollIntoView({ behavior: 'smooth', block: 'start' });
			}
		}, 100);
	});

	self.activeProcedure.subscribe(function (newValue) {
		if (!newValue) return;
		setTimeout(function () {
			const details = document.getElementById('procDetails');
			if (details) {
				details.scrollIntoView({ behavior: 'smooth', block: 'start' });
			}
		}, 100);
	});

	self.Tables.filteredTables.subscribe(function (x) {		
		self.pager.totalRecords(x.length);
		self.pager.currentPage(1);
	});

	self.customSql = new customSqlModel(options, self.keys, self.Tables, self.activeTable);
	self.customTableMode = ko.observable(false);

	self.pagedTables = ko.computed(function () {
		var tables = self.Tables.filteredTables();
		var usedOnly = self.Tables.usedOnly();

		if (self.customTableMode()) {
			tables = _.filter(tables, function (x) { return x.CustomTable(); });
		} else {
			tables = _.filter(tables, function (x) { return !x.CustomTable(); });
		}

		if (usedOnly) {
			tables = _.filter(tables, function (x) { return x.Selected(); });
		}

		self.pager.totalRecords(tables.length);

		var pageNumber = self.pager.currentPage();
		var pageSize = self.pager.pageSize();

		var startIndex = (pageNumber-1) * pageSize;
		var endIndex = startIndex + pageSize;
		return tables.slice(startIndex, endIndex < tables.length ? endIndex : tables.length);
	});

	self.foundProcedures = ko.observableArray([]);
	self.searchProcedureTerm = ko.observable("");
	self.Joins = ko.observableArray([]);
	self.Joins.subscribe(function () {
		self.isDirty(true);
	});
	self.reorderableJoins = ko.observableArray([]);
	self.editingJoin = ko.observable(null);
	self.editJoin = function (join) { self.editingJoin(join); };
	self.isEditingJoin = function (join) { return self.editingJoin() === join; };
	self.joinTableText = function (table) {
		return table ? ko.unwrap(table.DisplayName) || ko.unwrap(table.TableName) : '';
	};
	self.joinColumnText = function (table, columnName) {
		var name = ko.unwrap(columnName);
		if (!table || !name) return name || '';
		var col = _.find(ko.unwrap(table.availableColumns) || [], function (c) { return ko.unwrap(c.ColumnName) === name; });
		return col ? ko.unwrap(col.DisplayName) || name : name;
	};
	document.addEventListener('mousedown', function (e) {
		if (!self.editingJoin()) return;
		if ($(e.target).closest('.join-row-editing, .modal, .dropdown-menu, .bootbox, .toast').length) return;
		self.editingJoin(null);
	}, true);

	self.trackJoinChanges = function (join) {
		// Knockout re-writes select values whenever the option list re-renders, so compare before flagging dirty
		function watch(obs, key) {
			var last = key(obs());
			obs.subscribe(function (v) {
				var now = key(v);
				if (now !== last) { last = now; self.isDirty(true); }
			});
		}
		var tableId = function (t) { return t ? ko.unwrap(t.Id) : 0; };
		var text = function (x) { return x || ''; };
		watch(join.JoinTable, tableId);
		watch(join.OtherTable, tableId);
		watch(join.FieldName, text);
		watch(join.JoinFieldName, text);
		watch(join.JoinType, text);
	};


	self.currentConnectionKey = ko.observable(self.keys.DatabaseApiKey);
	
	self.currentAppConnectionKey = ko.pureComputed(function () {
		var dc = _.find(self.DataConnections(), function (x) { return x.DataConnectGuid == self.currentConnectionKey(); });
		return dc ? (dc.ConnectionKey || '') : '';
	});
	self.canSwitchConnection = ko.computed(function () {
		return self.currentConnectionKey() != self.keys.DatabaseApiKey;
	});
	// Switches the whole app (reports, dashboards and schedules) to the chosen Workspace
	self.switchConnection = function () {
		if (self.canSwitchConnection()) {
			bootbox.confirm("Switch the whole app to this Workspace? Everyone's reports, dashboards and scheduled reports will use it from now on.", function (r) {
				if (!r) return;
				ajaxcall({
					url: options.switchWorkspaceUrl,
					type: 'POST',
					data: JSON.stringify({ dataConnect: self.currentConnectionKey() })
				}).done(function (response) {
					if (!response || !response.success) {
						toastr.error((response && response.message) || 'Could not switch the Workspace');
						return;
					}
					toastr.success(response.message);
					window.location.href = window.location.pathname;
				});
			});
		}
	}

	var joinColumnFilter = function (getText) {
		var f = { search: ko.observable(''), selected: ko.observableArray([]), getText: getText };
		f.values = ko.pureComputed(function () {
			var list = _.uniq(_.filter(_.map(self.Joins(), function (j) { return getText(j); }), Boolean));
			return _.sortBy(list, function (v) { return v.toLowerCase(); });
		});
		f.visibleValues = ko.pureComputed(function () {
			var q = (f.search() || '').toLowerCase();
			return q ? _.filter(f.values(), function (v) { return v.toLowerCase().indexOf(q) >= 0; }) : f.values();
		});
		f.active = ko.pureComputed(function () { return f.selected().length > 0 || !!f.search(); });
		f.matches = function (j) {
			var text = getText(j);
			if (!text) return true;
			if (f.selected().length) return f.selected.indexOf(text) >= 0;
			var q = f.search();
			return !q || text.toLowerCase().indexOf(q.toLowerCase()) >= 0;
		};
		f.selectShown = function () { f.selected(_.union(f.selected(), f.visibleValues())); };
		f.clear = function () { f.search(''); f.selected([]); };
		return f;
	};

	self.JoinFilters = {
		primaryTable: joinColumnFilter(function (j) { return self.joinTableText(j.JoinTable()); }),
		primaryField: joinColumnFilter(function (j) { return self.joinColumnText(j.JoinTable(), j.FieldName()); }),
		joinType: joinColumnFilter(function (j) { return (j.JoinType() || '').toUpperCase(); }),
		joinTable: joinColumnFilter(function (j) { return self.joinTableText(j.OtherTable()); }),
		joinField: joinColumnFilter(function (j) { return self.joinColumnText(j.OtherTable(), j.JoinFieldName()); }),
		newOnly: ko.observable(false)
	};
	self.JoinFilters.anyActive = ko.pureComputed(function () {
		var f = self.JoinFilters;
		return f.primaryTable.active() || f.primaryField.active() || f.joinType.active() || f.joinTable.active() || f.joinField.active();
	});
	self.JoinFilters.clearAll = function () {
		var f = self.JoinFilters;
		f.primaryTable.clear(); f.primaryField.clear(); f.joinType.clear(); f.joinTable.clear(); f.joinField.clear();
	};
	self.newJoinsCount = ko.computed(function () {
		return _.filter(self.Joins(), function (x) { return ko.unwrap(x.isNew); }).length;
	});
	self.newJoinsCount.subscribe(function (n) { if (n === 0) self.JoinFilters.newOnly(false); });

	self.filteredJoins = ko.computed(function () {
		var f = self.JoinFilters;
		var newOnly = f.newOnly();
		var checks = [f.primaryTable, f.primaryField, f.joinType, f.joinTable, f.joinField];
		_.forEach(checks, function (c) { c.selected(); c.search(); });

		return _.filter(self.Joins(), function (x) {
			return (!newOnly || ko.unwrap(x.isNew)) && _.every(checks, function (c) { return c.matches(x); });
		});
	});

	self.joinsPager = new pagerViewModel({ autoPage: true });

	self.pagedJoins = ko.computed(function () {
		var joins = self.filteredJoins();

		var pageNumber = self.joinsPager.currentPage();
		var pageSize = self.joinsPager.pageSize();

		var startIndex = (pageNumber - 1) * pageSize;
		var endIndex = startIndex + pageSize;
		return joins.slice(startIndex, endIndex < joins.length ? endIndex : joins.length);
	});

	self.pagedJoins.subscribe(function (paged) {
		self.reorderableJoins(paged.slice());
	});

	self.filteredJoins.subscribe(function (x) {
		self.joinsPager.totalRecords(x.length);
		self.joinsPager.currentPage(1);
	});

	self.JoinTypes = ["INNER", "LEFT", "RIGHT", "CROSS"];

	self.filterJoinsSorted = function () {
		ko.toJS(self.filteredJoins());
	};

	self.sortDirection = {
		primaryTable: ko.observable(true),  // true for ascending, false for descending
		primaryField: ko.observable(true),
		joinType: ko.observable(true),
		joinTable: ko.observable(true),
		joinField: ko.observable(true)
	};
	// Sorting functions
	self.sortByPrimaryTable = function () {
		var direction = self.sortDirection.primaryTable();
		self.Joins.sort(function (a, b) {
			var aValue = a.JoinTable().DisplayName().toLowerCase();
			var bValue = b.JoinTable().DisplayName().toLowerCase();
			return direction ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
		});
		self.sortDirection.primaryTable(!direction);
	};
	self.sortByField = function () {
		var direction = self.sortDirection.primaryField();
		self.Joins.sort(function (a, b) {
			var aValue = a.FieldName().toLowerCase();
			var bValue = b.FieldName().toLowerCase();
			return direction ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
		});
		self.sortDirection.primaryField(!direction);
	};
	self.sortByJoinType = function () {
		var direction = self.sortDirection.joinType();
		self.Joins.sort(function (a, b) {
			var aValue = a.JoinType().toLowerCase();
			var bValue = b.JoinType().toLowerCase();
			return direction ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
		});
		self.sortDirection.joinType(!direction);
	};
	self.sortByJoinTable = function () {
		var direction = self.sortDirection.joinTable();
		self.Joins.sort(function (a, b) {
			var aValue = a.OtherTable().DisplayName().toLowerCase();
			var bValue = b.OtherTable().DisplayName().toLowerCase();
			return direction ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
		});
		self.sortDirection.joinTable(!direction);
	};
	self.sortByJoinField = function () {
		var direction = self.sortDirection.joinField();
		self.Joins.sort(function (a, b) {
			var aValue = a.JoinFieldName().toLowerCase();
			var bValue = b.JoinFieldName().toLowerCase();
			return direction ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
		});
		self.sortDirection.joinField(!direction);
	};

	self.joinSorted = function (args) {
		// Rebuild full Joins list with page items in their new drag order
		var allJoins = self.Joins();
		var pageItemSet = new Set(self.reorderableJoins());
		var reordered = self.reorderableJoins();
		var result = [];
		var pageIdx = 0;
		for (var i = 0; i < allJoins.length; i++) {
			if (pageItemSet.has(allJoins[i])) {
				result.push(reordered[pageIdx++]);
			} else {
				result.push(allJoins[i]);
			}
		}
		// Assign sequential JoinOrder to all items
		_.forEach(result, function (e, i) {
			e.JoinOrder(i);
		});
		self.Joins(result);
		self.isDirty(true);
	};

	self.visualizeJoins = function () {
		$("#joinModal").modal("show");

		setTimeout(function () {
			var tables = self.Tables.availableTables() || [];
			var joins = self.Joins() || [];
			var only = self.diagramTableFilter();
			if (only) {
				joins = _.filter(joins, function (j) { return j.TableId() == only || j.JoinedTableId() == only; });
				var ids = {}; ids[only] = true;
				_.forEach(joins, function (j) { ids[j.TableId()] = true; ids[j.JoinedTableId()] = true; });
				tables = _.filter(tables, function (t) { return ids[t.Id()]; });
			}

			tables.sort(function (a, b) {
				return a.TableName().localeCompare(b.TableName());
			});

			var joinedColsMap = {};
			joins.forEach(function (j) {
				if (!joinedColsMap[j.TableId()]) joinedColsMap[j.TableId()] = new Set();
				joinedColsMap[j.TableId()].add(j.FieldName());
				if (!joinedColsMap[j.JoinedTableId()]) joinedColsMap[j.JoinedTableId()] = new Set();
				joinedColsMap[j.JoinedTableId()].add(j.JoinFieldName());
			});

			var container = document.getElementById("joinDiagram");
			container.innerHTML = "";

			var svgNS = "http://www.w3.org/2000/svg";
			var svg = document.createElementNS(svgNS, "svg");
			svg.style.position = "absolute";

			var defs = document.createElementNS(svgNS, "defs");
			var marker = document.createElementNS(svgNS, "marker");
			marker.setAttribute("id", "arrow");
			marker.setAttribute("viewBox", "0 0 10 10");
			marker.setAttribute("refX", "10");
			marker.setAttribute("refY", "5");
			marker.setAttribute("markerWidth", "5");
			marker.setAttribute("markerHeight", "5");
			marker.setAttribute("orient", "auto");
			var arrowPath = document.createElementNS(svgNS, "path");
			arrowPath.setAttribute("d", "M0,0 L10,5 L0,10 Z");
			arrowPath.setAttribute("fill", "#999");
			marker.appendChild(arrowPath);
			defs.appendChild(marker);
			svg.appendChild(defs);
			container.appendChild(svg);

			var tableWidth = 220;
			var rowHeight = 18;
			var titleHeight = 20;
			var sideMargin = 20;
			var spacingX = 30;
			var spacingY = 30;

			// We'll place N tables per row
			var containerWidth = container.clientWidth;
			// If the container is 0 at the start, you might need a fallback, e.g. 800
			if (containerWidth === 0) containerWidth = 800;

			var columnsPerRow = Math.max(1, Math.floor((containerWidth - sideMargin * 2) / (tableWidth + spacingX)));

			var offsetX = sideMargin;
			var offsetY = sideMargin;
			var currentColCount = 0;
			var rowMaxHeight = 0;

			var tableData = [];

			tables.forEach(function (t, index) {
				var name = t.TableName();
				var cols = t.Columns() || [];
				var boxHeight = 30 + (cols.length * rowHeight);

				var g = document.createElementNS(svgNS, "g");
				g.style.cursor = "move";

				var rect = document.createElementNS(svgNS, "rect");
				rect.classList.add("main-rect");
				rect.setAttribute("x", offsetX);
				rect.setAttribute("y", offsetY);
				rect.setAttribute("width", tableWidth);
				rect.setAttribute("height", boxHeight);
				rect.setAttribute("fill", "#fff");
				rect.setAttribute("stroke", "#333");
				rect.setAttribute("stroke-width", "1");
				g.appendChild(rect);

				var title = document.createElementNS(svgNS, "text");
				title.setAttribute("x", offsetX + 5);
				title.setAttribute("y", offsetY + 15);
				title.style.fontSize = "14px";
				title.style.fontWeight = "bold";
				title.setAttribute("fill", "#000");
				title.textContent = name;
				g.appendChild(title);

				var sep = document.createElementNS(svgNS, "line");
				sep.setAttribute("x1", offsetX);
				sep.setAttribute("x2", offsetX + tableWidth);
				sep.setAttribute("y1", offsetY + 25);
				sep.setAttribute("y2", offsetY + 25);
				sep.setAttribute("stroke", "#333");
				g.appendChild(sep);

				var colPositions = [];

				cols.forEach(function (c, idx2) {
					var colY = offsetY + 25 + titleHeight + (idx2 * rowHeight);
					var colX = offsetX + 5;
					var highlight = joinedColsMap[t.Id()] && joinedColsMap[t.Id()].has(c.ColumnName());

					if (highlight) {
						var bgRect = document.createElementNS(svgNS, "rect");
						bgRect.setAttribute("x", offsetX);
						bgRect.setAttribute("y", colY - rowHeight + 8);
						bgRect.setAttribute("width", tableWidth);
						bgRect.setAttribute("height", rowHeight);
						bgRect.setAttribute("fill", "#ffffcc");
						g.appendChild(bgRect);
					}

					var colText = document.createElementNS(svgNS, "text");
					colText.setAttribute("x", colX);
					colText.setAttribute("y", colY);
					colText.setAttribute("font-size", "12");
					colText.setAttribute("fill", "#000");
					colText.textContent = c.ColumnName();
					if (highlight) colText.classList.add("column-selected");
					g.appendChild(colText);

					colPositions.push({
						name: c.ColumnName(),
						x: colX,
						y: colY
					});
				});

				svg.appendChild(g);

				tableData.push({
					table: t,
					g: g,
					x: offsetX,
					y: offsetY,
					width: tableWidth,
					height: boxHeight,
					columns: colPositions
				});

				rowMaxHeight = Math.max(rowMaxHeight, boxHeight);
				currentColCount++;

				if (currentColCount === columnsPerRow || index === tables.length - 1) {
					offsetY += rowMaxHeight + spacingY;
					offsetX = sideMargin;
					rowMaxHeight = 0;
					currentColCount = 0;
				} else {
					offsetX += (tableWidth + spacingX);
				}
			});

			// Now we know how far we extended offsetY
			// If there's a partial row, rowMaxHeight might be 0, so let's just ensure we add sideMargin
			var totalDiagramHeight = offsetY + rowMaxHeight + sideMargin;
			if (totalDiagramHeight < 800) totalDiagramHeight = 800; // minimum or use the largest offset
			svg.setAttribute("width", containerWidth);
			svg.setAttribute("height", totalDiagramHeight);

			var lines = [];
			joins.forEach(function (j) {
				var t1 = tableData.find(function (td) { return td.table.Id() === j.TableId(); });
				var t2 = tableData.find(function (td) { return td.table.Id() === j.JoinedTableId(); });
				if (!t1 || !t2) return;

				var col1 = t1.columns.find(function (c) { return c.name === j.FieldName(); });
				var col2 = t2.columns.find(function (c) { return c.name === j.JoinFieldName(); });
				if (!col1 || !col2) return;

				var line = document.createElementNS(svgNS, "line");
				line.setAttribute("x1", col1.x - 10);
				line.setAttribute("y1", col1.y - 4);
				line.setAttribute("x2", col2.x - 10);
				line.setAttribute("y2", col2.y - 4);
				line.setAttribute("stroke", "#999");
				line.setAttribute("stroke-width", "1.5");
				line.setAttribute("marker-end", "url(#arrow)");
				svg.appendChild(line);

				lines.push({
					element: line,
					t1: t1,
					t2: t2,
					col1: col1,
					col2: col2
				});
			});

			function clearSelection() {
				tableData.forEach(function (td) {
					td.g.classList.remove("table-selected");
				});
				lines.forEach(function (l) {
					l.element.classList.remove("line-highlight");
				});
			}

			function highlightTable(data) {
				data.g.classList.add("table-selected");
				lines.forEach(function (l) {
					if (l.t1 === data || l.t2 === data) {
						l.element.classList.add("line-highlight");
					}
				});
			}

			function onMouseDown(e) {
				clearSelection();
				var g = e.currentTarget;
				g._dragging = true;
				g._startX = e.offsetX;
				g._startY = e.offsetY;
				var data = tableData.find(function (td) { return td.g === g; });
				highlightTable(data);
			}

			function onMouseUp(e) {
				e.currentTarget._dragging = false;
			}

			function onMouseMove(e) {
				var g = e.currentTarget;
				if (!g._dragging) return;
				var dx = e.offsetX - g._startX;
				var dy = e.offsetY - g._startY;
				g._startX = e.offsetX;
				g._startY = e.offsetY;
				var data = tableData.find(function (td) { return td.g === g; });
				data.x += dx;
				data.y += dy;

				var rect = g.querySelector("rect.main-rect");
				rect.setAttribute("x", data.x);
				rect.setAttribute("y", data.y);

				var allText = g.querySelectorAll("text");
				if (allText.length) {
					var titleText = allText[0];
					titleText.setAttribute("x", data.x + 5);
					titleText.setAttribute("y", data.y + 15);

					var sepLine = g.querySelector("line");
					if (sepLine) {
						sepLine.setAttribute("x1", data.x);
						sepLine.setAttribute("x2", data.x + data.width);
						sepLine.setAttribute("y1", data.y + 25);
						sepLine.setAttribute("y2", data.y + 25);
					}
				}

				data.columns.forEach(function (c, i) {
					c.x = data.x + 5;
					c.y = data.y + 25 + titleHeight + i * rowHeight;
					allText[i + 1].setAttribute("x", c.x);
					allText[i + 1].setAttribute("y", c.y);
				});

				var highlightRects = Array.prototype.filter.call(
					g.querySelectorAll("rect"),
					function (r) { return !r.classList.contains("main-rect"); }
				);
				highlightRects.forEach(function (r, i) {
					var newY = data.y + 25 + titleHeight + i * rowHeight - rowHeight + 8;
					r.setAttribute("x", data.x);
					r.setAttribute("y", newY);
				});

				// Update lines
				lines.forEach(function (l) {
					if (l.t1 === data || l.t2 === data) {
						var cx1 = l.col1.x - 10;
						var cy1 = l.col1.y - 4;
						var cx2 = l.col2.x - 10;
						var cy2 = l.col2.y - 4;
						l.element.setAttribute("x1", cx1);
						l.element.setAttribute("y1", cy1);
						l.element.setAttribute("x2", cx2);
						l.element.setAttribute("y2", cy2);
					}
				});
			}

			tableData.forEach(function (td) {
				td.g.addEventListener("mousedown", onMouseDown);
				td.g.addEventListener("mouseup", onMouseUp);
				td.g.addEventListener("mousemove", onMouseMove);
			});
		}, 200);
	};

	self.importJoins = ko.observableArray([]);
	self.importJoinsTitle = ko.observable('');
	self.importJoinsToAdd = ko.computed(function () { return _.filter(self.importJoins(), function (r) { return r.join && r.add(); }); });

	self.importJoinsAllSelected = ko.computed({
		read: function () {
			var addable = _.filter(self.importJoins(), function (r) { return r.join; });
			return addable.length > 0 && _.every(addable, function (r) { return r.add(); });
		},
		write: function (checked) {
			_.forEach(self.importJoins(), function (r) { if (r.join) r.add(checked); });
		}
	});

	function joinKey(t1, f1, t2, f2) {
		return t1 + "|" + (f1 || '').toLowerCase() + "|" + t2 + "|" + (f2 || '').toLowerCase();
	}
	function existingJoinKeys() {
		return new Set(_.map(self.Joins() || [], function (j) {
			return joinKey(j.JoinTable() ? j.JoinTable().Id() : j.TableId(), j.FieldName(), j.OtherTable() ? j.OtherTable().Id() : j.JoinedTableId(), j.JoinFieldName());
		}));
	}
	// A join is the same relation in either direction: the query builder swaps sides as needed
	self.joinExists = function (t1Id, f1, t2Id, f2) {
		var keys = existingJoinKeys();
		return keys.has(joinKey(t1Id, f1, t2Id, f2)) || keys.has(joinKey(t2Id, f2, t1Id, f1));
	};

	// candidates: { t1, f1, t2, f2, t1Name, t2Name } where t1/t2 are table view models (null when not selected)
	self.reviewJoins = function (title, candidates) {
		var existing = existingJoinKeys();
		var label = function (t, name, f) { return (t ? t.DisplayName() : (name || '?')) + "." + f; };
		var eq = function (a, b) { return (a || '').toLowerCase() === (b || '').toLowerCase(); };
		var findJoin = function (c) {
			return _.sortBy(_.filter(self.Joins(), function (j) {
				var a = j.JoinTable() ? j.JoinTable().Id() : j.TableId(), b = j.OtherTable() ? j.OtherTable().Id() : j.JoinedTableId();
				return (a === c.t1.Id() && b === c.t2.Id() && eq(j.FieldName(), c.f1) && eq(j.JoinFieldName(), c.f2))
					|| (a === c.t2.Id() && b === c.t1.Id() && eq(j.FieldName(), c.f2) && eq(j.JoinFieldName(), c.f1));
			}), function (j) { return (j.Conditions().length ? 0 : 2) + (j.JoinTable() && j.JoinTable().Id() === c.t1.Id() ? 0 : 1); })[0];
		};
		var rows = _.map(candidates, function (c) {
			var extra = c.extra || [];
			var row = { from: label(c.t1, c.t1Name, c.f1), to: label(c.t2, c.t2Name, c.f2), status: '', join: null, add: ko.observable(false),
				conditions: _.map(extra, function (e) { return 'AND ' + e.f1 + ' = ' + e.f2; }).join(' ') };
			if (!c.t1 || !c.t2) {
				row.status = 'Table not selected';
			} else if (c.t1.Id() === c.t2.Id()) {
				row.status = 'Self join not supported'; // the join editor cannot pick the same table on both sides
			} else if (existing.has(joinKey(c.t1.Id(), c.f1, c.t2.Id(), c.f2)) || existing.has(joinKey(c.t2.Id(), c.f2, c.t1.Id(), c.f1))) {
				var target = findJoin(c);
				var missing = !target ? [] : _.filter(extra, function (e) {
					var forward = target.JoinTable() && target.JoinTable().Id() === c.t1.Id();
					return !_.some(target.Conditions(), function (x) {
						return forward ? eq(x.FieldName(), e.f1) && eq(x.JoinFieldName(), e.f2) : eq(x.FieldName(), e.f2) && eq(x.JoinFieldName(), e.f1);
					});
				});
				if (missing.length) {
					row.status = 'Add AND conditions';
					row.add(true);
					row.join = true;
					row.update = { target: target, forward: target.JoinTable() && target.JoinTable().Id() === c.t1.Id(), missing: missing };
				} else {
					row.status = 'Already exists';
				}
			} else {
				existing.add(joinKey(c.t1.Id(), c.f1, c.t2.Id(), c.f2));
				row.status = 'New';
				row.add(true);
				row.join = { TableId: c.t1.Id(), JoinedTableId: c.t2.Id(), JoinType: self.JoinTypes[0], FieldName: c.f1, JoinFieldName: c.f2,
					JoinConditions: extra.length ? JSON.stringify(_.map(extra, function (e) { return { TableId: c.t1.Id(), FieldName: e.f1, JoinedTableId: c.t2.Id(), JoinFieldName: e.f2 }; })) : null };
			}
			return row;
		});
		// New first, then already-existing, then the ones we cannot add
		var order = { 'New': 0, 'Add AND conditions': 1, 'Already exists': 2, 'Self join not supported': 3, 'Table not selected': 4 };
		self.importJoins(_.sortBy(rows, function (r) { return order[r.status]; }));
		self.importJoinsTitle(title);
		$('#import-joins-modal').modal('show');
	};

	self.confirmImportJoins = function () {
		var updates = _.filter(self.importJoinsToAdd(), function (r) { return r.update; });
		_.forEach(updates, function (r) {
			_.forEach(r.update.missing, function (e) {
				r.update.target.Conditions.push(self.newJoinCondition(r.update.forward ? e.f1 : e.f2, r.update.forward ? e.f2 : e.f1));
			});
		});
		if (updates.length) self.isDirty(true);
		var newJoins = _.map(_.reject(self.importJoinsToAdd(), function (r) { return r.update; }), function (r) {
			var j = self.setupJoin(r.join);
			j.isNew = true;
			self.trackJoinChanges(j);
			return j;
		});
		$('#import-joins-modal').modal('hide');
		if (updates.length) toastr.success("Added AND conditions to " + updates.length + " existing joins. Click Save Joins to keep them.");
		if (newJoins.length === 0) return;
		self.Joins.push.apply(self.Joins, newJoins);
		self.isDirty(true);
		toastr.success("Added " + newJoins.length + " joins. Click Save Joins to keep them.");
	};

	// Guess joins from column names: FooId in one table matching the first (key) column of table Foo, or the same *Id column in both
	self.AddAllRelations = function () {
		var tables = _.filter(self.Tables.model(), function (t) { return t.Id() > 0 && t.Columns().length > 0; });
		if (tables.length === 0) {
			toastr.error("Please select and save some tables first");
			return;
		}
		function isIdField(name) {
			return name && name.toLowerCase().endsWith("id") && name.toLowerCase() != "id";
		}
		var seen = {}, candidates = [];
		function suggest(t1, f1, t2, f2) {
			var k = joinKey(t1.Id(), f1, t2.Id(), f2), rk = joinKey(t2.Id(), f2, t1.Id(), f1);
			if (seen[k] || seen[rk]) return;
			seen[k] = true;
			candidates.push({ t1: t1, f1: f1, t2: t2, f2: f2 });
		}
		_.forEach(tables, function (t1) {
			var t1Key = t1.Columns()[0].ColumnName();
			_.forEach(t1.Columns(), function (c1) {
				var col1 = c1.ColumnName();
				_.forEach(tables, function (t2) {
					if (t1.Id() === t2.Id()) return;
					var t2Key = t2.Columns()[0].ColumnName();
					if (!isIdField(t2Key)) return;
					var byId = isIdField(col1) && (col1.toLowerCase() === t2.TableName().toLowerCase() + "id" || col1.toLowerCase() === t2Key.toLowerCase());
					var bySameName = !byId && isIdField(col1) && _.some(t2.Columns(), function (c2) { return c2.ColumnName() === col1; });
					// one direction is enough, the query builder joins either way; reverse kept for reference
					if (byId) { suggest(t1, col1, t2, t2Key); /* suggest(t2, t2Key, t1, col1); */ }
					else if (bySameName) { suggest(t1, col1, t2, col1); /* suggest(t2, col1, t1, col1); */ }
				});
			});
		});
		if (candidates.length === 0) {
			toastr.info("No matching columns found for automatic joins.");
			return;
		}
		self.reviewJoins('Auto Add Joins (suggested from column names)', candidates);
	};

	// Read the foreign keys from the database and offer them as joins (child column -> referenced key)
	self.ImportRelationsFromDatabase = function () {
		var savedTables = _.filter(self.Tables.model(), function (t) { return t.Id() > 0; });
		if (savedTables.length === 0) {
			toastr.error("Please select and save some tables first");
			return;
		}
		function findTable(schema, name) {
			return _.find(savedTables, function (t) {
				return (t.TableName() || '').toLowerCase() === (name || '').toLowerCase()
					&& (!schema || !t.SchemaName() || t.SchemaName().toLowerCase() === schema.toLowerCase());
			});
		}
		ajaxcall({
			url: options.getDatabaseRelationsUrl,
			type: 'POST',
			data: JSON.stringify({ accountKey: self.keys.AccountApiKey, dataConnectKey: self.currentConnectionKey() || self.keys.DatabaseApiKey })
		}).done(function (fks) {
			if (fks && fks.d) fks = fks.d;
			if (!fks || fks.length === 0) {
				toastr.info("No foreign keys were found in the database.");
				return;
			}
			var candidates = [], byConstraint = {};
			_.forEach(fks, function (fk) {
				var key = fk.ConstraintName ? [fk.ConstraintName, fk.SchemaName, fk.TableName, fk.JoinedSchemaName, fk.JoinedTableName].join('|') : null;
				if (key && byConstraint[key]) {
					byConstraint[key].extra.push({ f1: fk.ColumnName, f2: fk.JoinedColumnName });
					return;
				}
				var t1 = findTable(fk.SchemaName, fk.TableName);
				var t2 = findTable(fk.JoinedSchemaName, fk.JoinedTableName);
				var candidate = { t1: t1, f1: fk.ColumnName, t2: t2, f2: fk.JoinedColumnName, t1Name: fk.TableName, t2Name: fk.JoinedTableName, extra: [] };
				if (key) byConstraint[key] = candidate;
				candidates.push(candidate);
				// reverse direction not needed anymore
				//if (t1 && t2) candidates.push({ t1: t2, f1: fk.JoinedColumnName, t2: t1, f2: fk.ColumnName });
			});
			self.reviewJoins('Import Joins from Database (foreign keys)', candidates);
		});
	};

	self.diagramTableFilter = ko.observable('');
	self.diagramTableFilter.subscribe(function () {
		if ($('#joinModal').hasClass('show')) self.visualizeJoins();
	});
	self.editColumn = ko.observable();
	self.isStoredProcColumn = ko.observable();
	self.selectColumn = function (isStoredProcColumn, data, e) {
		self.isStoredProcColumn(null);
		self.editColumn(data);
		self.isStoredProcColumn(isStoredProcColumn);
	}
	self.editParameter = ko.observable();
	self.selectParameter = function (e) {
		self.editParameter(e);
	}

	self.editAllowedRoles = ko.observable();
	self.allRoles = ko.observableArray(); 
	self.selectAllowedRoles = function (e) {
		self.editAllowedRoles(e);
	}
	self.accessClientOptions = ko.pureComputed(function () {
		var item = self.editAllowedRoles() || {};
		var listed = self.clientIdOptions();
		return listed.concat(_.map(_.difference(item.SavedClients || [], _.map(listed, 'id')), function (id) { return { id: id, text: id }; }));
	});

	self.manageCategories = ko.observable();
	self.selectedCategory = function (e) {
		self.manageCategories(e);
	}
	self.isCategorySelected = function (category, selectedCategories) {
		return ko.utils.arrayFirst(selectedCategories(), function (item,index) {
			return item.CategoryId() === category.Id; // Match Id with CategoryId
		}) !== null; // Return true if a match is found
	};
	self.Categories = ko.observableArray([]); // Use observableArray to hold an array of objects.
	self.newCategoryName = ko.observable();
	self.newCategoryDescription = ko.observable();
	self.editingCategoryIndex = ko.observable(-1); // Use an index to track which category is being edited
	self.addCategory = function () {
		const newName = self.newCategoryName() ? self.newCategoryName().trim() : '';
		const newDescription = self.newCategoryDescription() ? self.newCategoryDescription().trim() : '';
		if (!newName) {
			toastr.error("Please provide Category Name");
			return;
		}
		const isDuplicateName = _.filter(self.Categories(), function (x) { return x.Name === newName; }).length > 0;
		if (isDuplicateName) {
			toastr.error("Category Name must be unique.");
			return;
		}
		self.Categories.push({
			Name: self.newCategoryName(),
			Description: self.newCategoryDescription(),
			Id:0
		});
		self.newCategoryName(null);
		self.newCategoryDescription(null);
	};

	self.removeCategory = function (category) {
		self.Categories.remove(category);
	};
	// Toggle edit mode for a category
	self.toggleEdit = function (index) {
		if (self.editingCategoryIndex() === index) {
			self.editingCategoryIndex(-1); // Stop editing if it's already being edited
		} else {
			self.editingCategoryIndex(index); // Set the index to the category being edited
		}
	};
	self.saveCategory = function (index) {
		const category = self.Categories()[index]; // Get the currently editing category
		const name = category.Name ? category.Name.trim() : '';
		const description = category.Description ? category.Description.trim() : '';
		if (!name) {
			toastr.error("Please provide Category Name");
			return;
		}
		const isDuplicateName = self.Categories().some((cat, idx) => idx !== index && cat.Name === name);
		if (isDuplicateName) {
			toastr.error("Category Name must be unique.");
			return;
		}
		self.editingCategoryIndex(-1);
		self.Categories.splice(index, 1, Object.assign({}, category, { Name: name, Description: description }));
	};
	self.saveCategories = function () {

		if (self.editingCategoryIndex() !== -1) {
			toastr.error("Please finish editing the current category before saving.");
			return; // Exit the function if editing
		}
		ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: options.saveCategoriesUrl,
				model: JSON.stringify({
					account: self.keys.AccountApiKey,
					dataConnect: self.keys.DatabaseApiKey,
					categories: self.Categories()
				})
			})
		}).done(function (x) {
			if (x.success) {
				toastr.success("Saved Categories ");
				self.LoadCategories();
			} else {
				toastr.error("Error saving Categories ");
			}
		});
	};
	self.deleteSchedule = function (e) {
		bootbox.confirm("Are you sure you would like to delete this Schedule? This cannot be undone.", function (r) {
			if (r) {
				ajaxcall({
					url: options.apiUrl,
					type: 'POST',
					data: JSON.stringify({
						method: options.deleteScheduleUrl,
						model: JSON.stringify({
							scheduleId: e.Id,
							account: self.keys.AccountApiKey,
							dataConnect: self.keys.DatabaseApiKey,
						})
					})
				}).done(function () {
					toastr.success("Deleted Schedule");
					self.LoadSchedules();
				});
			}
		});
	}

	self.LoadSchedules = function () {
		ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: options.getSchedulesUrl,
				model: JSON.stringify({
					account: self.keys.AccountApiKey,
					dataConnect: self.keys.DatabaseApiKey,
					bypassThrottle: true
				})
			})
		}).done(function (result) {
			if (result.d) result = result.d;

			self.schedules(result);
			// create the editor up front so time zones and email lists are loaded before the first edit
			if (!self.scheduleEditor() && _.some(result, function (r) { return (r.Schedules || []).length; })) {
				var builder = new scheduleBuilder('', options.getTimeZonesUrl, {}, options.reportsApiUrl, options.previewEmailListUrl);
				self.scheduleEditor({
					scheduleBuilder: builder,
					canDrilldown: function () { return builder.format() === 'EXCEL-SUB'; }
				});
			}
		});
	}

	// edit an existing schedule's timing, recipients and format; filters stay as saved on the schedule
	self.scheduleEditor = ko.observable(null);
	self.scheduleEditRow = ko.observable(null);
	self.editSchedule = function (row) {
		if (!self.scheduleEditor()) { toastr.error('Schedule editor is still loading, please try again'); return; }
		// older APIs only return the cron string, not the fields the editor needs
		if (!row.item.SelectedOption) { toastr.error('Editing schedules here needs the latest Dotnet Report API. Please edit it from the report instead.'); return; }
		self.scheduleEditor().scheduleBuilder.fromJs(row.item);
		self.scheduleEditRow(row);
		$('#setup-schedule-edit-modal').modal('show');
	};
	self.saveScheduleEdit = function () {
		var row = self.scheduleEditRow();
		var builder = self.scheduleEditor().scheduleBuilder;
		var data = builder.toJs();
		if (!row) return;
		if (!data) { toastr.error('Use Delete to remove a schedule'); return; }

		if (data.UseEmailQuery) {
			if (!(data.EmailQueryId > 0)) { toastr.error('Please choose an Email List'); return; }
		} else {
			var emails = (data.EmailTo || '').split(',').map(function (e) { return e.trim(); }).filter(function (e) { return e; });
			if (!emails.length || !emails.every(function (e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); })) {
				toastr.error('Please enter valid email address(es)');
				return;
			}
		}

		// keep what this editor doesn't change
		data.UserId = row.item.UserId || '';
		data.DataFilters = row.item.DataFilters || '';
		data.Filters = row.item.Filters || '';
		data.Timezone = data.TimeZone || '';
		data.ScheduleStart = data.ScheduleStart || null;
		data.ScheduleEnd = data.ScheduleEnd || null;
		var fmt = JSON.parse(data.Format);
		if (fmt.exportFormat === 'PDF' || fmt.exportFormat === 'WORD') {
			fmt.size = fmt.size || builder.selectedPageSize() || null;
			fmt.orientation = fmt.orientation || builder.selectedPageOrientation() || null;
		}
		data.Format = JSON.stringify(fmt);

		var model = row.isDashboard
			? { adminMode: true, dashboardId: row.dashboardId, scheduleData: JSON.stringify(data) }
			: { adminMode: true, reportId: row.reportId, scheduleData: JSON.stringify(data) };
		ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: row.isDashboard ? '/ReportApi/SaveDashboardSchedule' : '/ReportApi/SaveReportSchedule',
				model: JSON.stringify(model)
			})
		}).done(function (x) {
			if (x && x.d) x = x.d;
			if (x && x.Message) { toastr.error(x.Message); return; }
			toastr.success('Schedule saved');
			$('#setup-schedule-edit-modal').modal('hide');
			self.LoadSchedules();
		});
	};

	// Clean display of a schedule's export format (stored as JSON: {exportFormat, size, orientation}).
	self.formatDisplay = function (fmt) {
		if (!fmt) return '';
		try {
			if (typeof fmt === 'string' && fmt.trim().charAt(0) === '{') {
				var o = JSON.parse(fmt);
				var s = o.exportFormat || '';
				if (o.size) s += ' (' + o.size + (o.orientation ? ', ' + o.orientation : '') + ')';
				return s;
			}
			return fmt;
		} catch (e) { return fmt; }
	};

	self.sentHistory = ko.observableArray([]);
	self.sentHistoryPager = new pagerViewModel({ pageSize: 25 });
	self.sentHistoryPager.pageSizeOptions([10, 25, 50, 100, 200]);
	self.sentHistoryLoading = ko.observable(false);
	self.sentHistoryStartDate = ko.observable('');
	self.sentHistoryEndDate = ko.observable('');
	self.sentHistoryReport = ko.observable('');
	self.sentHistoryResult = ko.observable('');
	self.sentHistorySearched = ko.observable(false);
	self.sentHistoryLocalTime = ko.observable(false);
	self.sentHistoryTimeZone = ko.pureComputed(function () {
		if (!self.sentHistoryLocalTime()) return 'Times are in the report server\'s time zone.';
		var tz = '';
		try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { }
		return 'Shown in your local time' + (tz ? ' (' + tz + ')' : '') + '. Hover a time to see the server time.';
	});

	// server-side paging: page or page size changes re-query, but not while results are being applied
	var sentHistoryApplying = false, sentHistoryTimer = null;
	var queueSentHistory = function () {
		if (sentHistoryApplying || !self.sentHistorySearched()) return;
		clearTimeout(sentHistoryTimer);
		sentHistoryTimer = setTimeout(function () { self.loadSentHistory(self.sentHistoryPager.currentPage()); }, 0);
	};
	self.sentHistoryPager.currentPage.subscribe(queueSentHistory);
	self.sentHistoryPager.pageSize.subscribe(queueSentHistory);

	var setSentHistoryPaging = function (page, totalPages, total) {
		sentHistoryApplying = true;
		self.sentHistoryPager.pages(Math.max(totalPages, 1));
		self.sentHistoryPager.totalRecords(total);
		self.sentHistoryPager.currentPage(page);
		sentHistoryApplying = false;
	};

	self.clearSentHistory = function () {
		self.sentHistoryStartDate('');
		self.sentHistoryEndDate('');
		self.sentHistoryReport('');
		self.sentHistoryResult('');
		self.sentHistory([]);
		self.sentHistorySearched(false);
		setSentHistoryPaging(1, 1, 0);
	}

	self.loadSentHistory = function (page) {
		if (!page || page < 1) page = 1;
		self.sentHistoryLoading(true);
		var model = {
			account: self.keys.AccountApiKey,
			dataConnect: self.keys.DatabaseApiKey,
			page: page,
			pageSize: self.sentHistoryPager.pageSize()
		};
		if (self.sentHistoryStartDate()) model.startDate = self.sentHistoryStartDate();
		if (self.sentHistoryEndDate()) model.endDate = self.sentHistoryEndDate();
		var report = $.trim(self.sentHistoryReport() || '');
		if (/^\d+$/.test(report)) model.reportId = parseInt(report, 10);
		else if (report) model.reportName = report;
		if (self.sentHistoryResult()) model.result = self.sentHistoryResult();
		self.sentHistorySearched(true);
		ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: '/ReportApi/GetScheduleSentHistory',
				model: JSON.stringify(model)
			})
		}).done(function (result) {
			if (result && result.d) result = result.d;
			if (!result) result = { items: [], page: 1, total: 0, totalPages: 0 };
			var items = result.items || [];
			var local = items.length > 0 && !!items[0].createdOn;
			self.sentHistoryLocalTime(local);
			self.sentHistory(_.map(items, function (x) {
				// older APIs only send server time without an offset, so format it as-is
				var d = local ? new Date(x.createdOn) : new Date(String(x.created || '').replace(' ', 'T'));
				x.createdDisplay = !isNaN(d) ? d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : x.created;
				return x;
			}));
			setSentHistoryPaging(result.page || 1, result.totalPages || 0, result.total || 0);
		}).always(function () {
			self.sentHistoryLoading(false);
		});
	}
	self.LoadCategories = function () {
		ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: options.getCategoriesUrl,
				model: JSON.stringify({
					account: self.keys.AccountApiKey,
					dataConnect: self.keys.DatabaseApiKey
				})
			})
		}).done(function (result) {
			if (result.d) result = result.d;
			self.Tables.model().forEach(function (t) {
				t.Categories(_.map(t.Categories(), function (e) {
					return result.find(r => r.Id === (typeof e.Id === 'function' ? e.Id() : e.Id));
				}).filter(Boolean));
			});
			self.Categories(result);
		});
	}
	self.newDataConnection = {
		Name: ko.observable(),
		ConnectionKey: ko.observable(),
		UseSchema: ko.observable(),
		DatabaseType: ko.observable(),
		copySchema: ko.observable(false),
		copyFrom: ko.observable(),
	}
	self.editingDataConnection = ko.observable(false);

	self.editDataConnectionModal = function () {
		self.editingDataConnection(true);
		var dc = self.DataConnections().find(x => self.currentConnectionKey() == x.DataConnectGuid);

		if (!dc) {
			toastr.error('Could not find Data Connection Details');
			return;
		}
		self.newDataConnection.Name(dc.DataConnectName);
		self.newDataConnection.ConnectionKey(dc.ConnectionKey);
		self.newDataConnection.UseSchema(dc.UseSchema);
		self.newDataConnection.DatabaseType(dc.DatabaseType);
	}
	self.newDataConnectionModal = function () {
		self.editingDataConnection(false);
		self.newDataConnection.Name('');
		self.newDataConnection.ConnectionKey('');
		self.newDataConnection.UseSchema(false);
		self.newDataConnection.DatabaseType('MS SQL');
	}

	self.updateDataConnection = function () {
		$(".form-group").removeClass("has-error");
		if (!self.newDataConnection.Name()) {
			$("#add-conn-name").closest(".form-group").addClass("has-error");
			return false;
		}
		if (!self.newDataConnection.ConnectionKey()) {
			$("#add-conn-key").closest(".form-group").addClass("has-error");
			return false;
		}

		ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: options.updateDataConnectionUrl,
				model: JSON.stringify({
					account: self.keys.AccountApiKey,
					dataConnect: self.currentConnectionKey(),
					useSchema: self.newDataConnection.UseSchema(),
					dbType: self.newDataConnection.DatabaseType(),
					connectionKey: self.newDataConnection.ConnectionKey(),
					connectName: self.newDataConnection.Name()
				})
			})
		}).done(function (result) {			
			var dc = self.DataConnections().find(x => self.currentConnectionKey() == x.DataConnectGuid);
			dc.DataConnectName = self.newDataConnection.Name();
			dc.ConnectionKey = self.newDataConnection.ConnectionKey();
			dc.UseSchema = self.newDataConnection.UseSchema();
			dc.DatabaseType = self.newDataConnection.DatabaseType();
			toastr.success("Data Connection updated successfully");
			$('#add-connection-modal').modal('hide');
		});

		return true;
	}

	self.addDataConnection = function () {
		$(".form-group").removeClass("has-error");
		if (!self.newDataConnection.Name()) {
			$("#add-conn-name").closest(".form-group").addClass("has-error");
			return false;
		}
		if (!self.newDataConnection.ConnectionKey()) {
			$("#add-conn-key").closest(".form-group").addClass("has-error");
			return false;
		}

		ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: options.addDataConnectionUrl,
				model: JSON.stringify({
					account: self.keys.AccountApiKey,
					dataConnect: self.newDataConnection.copySchema() ? self.newDataConnection.copyFrom() : self.keys.DatabaseApiKey,
					newDataConnect: self.newDataConnection.Name(),
					connectionKey: self.newDataConnection.ConnectionKey(),
					copySchema: self.newDataConnection.copySchema(),
					useSchema: self.newDataConnection.UseSchema(),
					dbType: self.newDataConnection.DatabaseType()
				})
			})
		}).done(function (result) {
			self.DataConnections.push({
				Id: result.Id,
				DataConnectName: self.newDataConnection.Name(),
				ConnectionKey: self.newDataConnection.ConnectionKey(),
				DataConnectGuid: result.DataConnectGuid,
				UseSchema: result.UseSchema || false,
				DatabaseType: result.DatabaseType
			});

			self.newDataConnection.Name('');
			self.newDataConnection.ConnectionKey('');
			toastr.success("Data Connection added successfully");
			$('#add-connection-modal').modal('hide');
		});

		return true;
	}

	self.newJoinCondition = function (fieldName, joinFieldName) {
		var c = { FieldName: ko.observable(fieldName || ''), JoinFieldName: ko.observable(joinFieldName || '') };
		c.FieldName.subscribe(function () { self.isDirty(true); });
		c.JoinFieldName.subscribe(function () { self.isDirty(true); });
		return c;
	};

	self.setupJoin = function (item) {
		item.JoinTable = ko.observable();
		item.OtherTable = ko.observable();
		item.originalField = item.FieldName;
		item.originalJoinField = item.JoinFieldName;
		item.isNew = false;

		item = ko.mapping.fromJS(item);

		var storedConditions = [];
		try { storedConditions = JSON.parse(ko.unwrap(item.JoinConditions) || '[]') || []; } catch (e) { }
		item.Conditions = ko.observableArray(_.map(storedConditions, function (c) {
			var sameSide = c.TableId == ko.unwrap(item.TableId);
			return self.newJoinCondition(sameSide ? c.FieldName : c.JoinFieldName, sameSide ? c.JoinFieldName : c.FieldName);
		}));
		item.addCondition = function () { item.Conditions.push(self.newJoinCondition('', '')); self.isDirty(true); };
		item.removeCondition = function (c) { item.Conditions.remove(c); self.isDirty(true); };

		item.OtherTables = ko.computed(function () {
			return $.map(self.Tables.model(), function (subitem) {

				return ((item.JoinTable() != null && subitem.Id() == item.JoinTable().Id()) || subitem.Id() <= 0) ? null : subitem;

			});
		});

		item.OtherTable.subscribe(function (subitem) {
			//subitem.loadFields().done(function () {
			//item.FieldName(item.originalField());
			//item.JoinFieldName(item.originalJoinField());
			//}); // Make sure fields are loaded
		})

		item.JoinTable.subscribe(function (subitem) {
			//subitem.loadFields().done(function () {
			//item.FieldName(item.originalField());
			//item.JoinFieldName(item.originalJoinField());
			//}); // Make sure fields are loaded
		})

		item.DeleteJoin = function () {
			bootbox.confirm("Are you sure you would like to delete this Join?", function (r) {
				if (r) {
					self.Joins.remove(item);
				}
			});
		};

		item.JoinTable(_.filter(self.Tables.model(), function (x) { return x.Id() == item.TableId(); })[0]);
		item.OtherTable(_.filter(item.OtherTables(), function (x) { return x.Id() == item.JoinedTableId(); })[0]);

		return item;
	};

	self.LoadDataConnections = function () {

		ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: options.getDataConnectionsUrl,
				model: JSON.stringify({
					account: self.keys.AccountApiKey,
					dataConnect: self.keys.DatabaseApiKey
				})
			})
		}).done(function (result) {
			self.DataConnections(result);
			self.currentConnectionKey(self.keys.DatabaseApiKey);
		});
	}

	self.searchStoredProcedure = function () {
		if (!self.searchProcedureTerm()) {
			toastr.error('Please enter a term to search stored procs');
			return false;
		}
		self.foundProcedures([]);
		ajaxcall({
			url: options.searchProcUrl,
			type: 'POST',
			data: JSON.stringify({
				value: self.searchProcedureTerm(),
				accountKey: self.keys.AccountApiKey,
				dataConnectKey: self.keys.DatabaseApiKey
			})
		}).done(function (result) {
			if (result.d) result = result.d;

			if (result.length == 0) {
				toastr.error('No matching stored proc found, please try again.');
			}
			_.forEach(result, function (s) {
				_.forEach(s.Columns, function (c) {
					c.DisplayName = ko.observable(c.DisplayName);
				});
				_.forEach(s.Parameters, function (p) {
					p.DisplayName = ko.observable(p.DisplayName);
					p.ParameterValue = ko.observable(p.ParameterValue);
				});

				s.DisplayName = ko.observable(s.DisplayName);
			});

			self.foundProcedures(result)
		});

		return false;
	}
	self.exportProcedureJson = function (procName) {
		var proc = _.find(self.Procedures.savedProcedures(), function (e) {
			return ko.unwrap(e.TableName) === ko.unwrap(procName);
		});
		var e = ko.mapping.toJS(proc, {
			'ignore': ["dataTable", "deleteTable", "JoinTable"]
		});
		var exportJson = JSON.stringify(e, null, 2)
		downloadJson(exportJson, e.TableName + ' Procedure' +'.json', 'application/json');
	}
	self.saveProcedure = function (procName, adding, jsonProcedure) {
		var proc = jsonProcedure ? jsonProcedure : _.find(adding === true ? self.foundProcedures() : self.Procedures.savedProcedures(), function (e) {
			return ko.unwrap(e.TableName) === ko.unwrap(procName);
		});
		if (!proc) {
			toastr.error('Could not find the Procedure to save, please reload the page and try again');
			return;
		}

		var e = ko.mapping.toJS(proc, {
			'ignore': ["dataTable", "deleteTable", "JoinTable"]
		});

		ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: options.saveProcUrl,
				model: JSON.stringify({
					model: jsonProcedure ? jsonProcedure : e,
					account: self.keys.AccountApiKey,
					dataConnect: self.keys.DatabaseApiKey
				})
			})
		}).done(function (result) {
			if (!result) {
				toastr.error('Error saving Procedure: ' + result.Message);
				return false;
			}
			options.audit.saved('procedure', result, !_.some(self.Procedures.savedProcedures(), function (p) { return ko.unwrap(p.Id) === result; }));

			if (adding) {
				var replaced = _.find(self.Procedures.savedProcedures(), function (e) {
					return ko.unwrap(e.TableName) === ko.unwrap(procName);
				});
				self.Procedures.savedProcedures.remove(replaced);
				proc.Id = result;
				proc = ko.mapping.fromJS(proc);
				self.Procedures.setupProcedure(proc);
				self.Procedures.savedProcedures.push(proc);
				if (replaced && self.activeProcedure() === replaced) self.activeProcedure(proc);
			}

			toastr.success("Saved Procedure " + e.TableName);
		});

		return false;
	}

	self.LoadJoins = function () {
		// Load and setup Relations

		ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: options.getRelationsUrl,
				model: JSON.stringify({
					account: self.keys.AccountApiKey,
					dataConnect: self.keys.DatabaseApiKey
				})
			})
		}).done(function (result) {
			result.sort(function (a, b) { return (a.JoinOrder || 0) - (b.JoinOrder || 0); });
			self.Joins($.map(result, function (item) {
				var join = self.setupJoin(item);
				self.trackJoinChanges(join);
				return join;
			}));
			self.isDirty(false);
		});
	};

	self.showNewJoinRow = ko.observable(false);
	self.NewJoin = ko.observable(self.setupJoin({
		TableId: 0,
		JoinedTableId: 0,
		JoinType: "INNER",
		FieldName: "",
		JoinFieldName: ""
	}));

	self.ConfirmAddJoin = function () {
		const join = self.NewJoin();

		if (!join.JoinTable() || !join.OtherTable()) {
			toastr.error("Please select both Primary Table and Join Table.");
			return;
		}

		if (!join.FieldName() || !join.JoinFieldName()) {
			toastr.error("Please select both join fields.");
			return;
		}

		if (self.joinExists(join.JoinTable().Id(), join.FieldName(), join.OtherTable().Id(), join.JoinFieldName())) {
			toastr.error("Cannot add as this join already exists");
			return;
		}

		join.isNew = true;
		self.trackJoinChanges(join);
		self.Joins.push(join);
		// Reset form
		self.NewJoin(self.setupJoin({
			TableId: 0,
			JoinedTableId: 0,
			JoinType: "INNER",
			FieldName: "",
			JoinFieldName: ""
		}));
		self.showNewJoinRow(false);
	};

	self.AddJoin = function () {
		self.showNewJoinRow(true);
	};

	self.DeleteVisibleJoins = function () {
		const filtered = self.filteredJoins();
		const total = self.Joins().length;

		// Decide message
		var message = filtered.length < total
			? `Only filtered joins (${filtered.length}) will be deleted. This cannot be undone.<br><br>Do you want to continue?`
			: `No filters applied. All ${total} joins will be deleted. This cannot be undone.<br><br>Are you sure you want to continue?`;

		bootbox.confirm({
			title: "Confirm Delete",
			message: message,
			buttons: {
				cancel: {
					label: 'Cancel',
					className: 'btn-secondary'
				},
				confirm: {
					label: 'Delete',
					className: 'btn-danger'
				}
			},
			callback: function (result) {
				if (result) {
					self.Joins.removeAll(filtered);
					self.isDirty(true);
					toastr.success(filtered.length + " join(s) deleted.");
				}
			}
		});
	};

	self.getJoinsToSave = function (filteredJoins) {
		_.forEach(self.Joins(), function (x) {
			x.TableId(x.JoinTable().Id());
			x.JoinedTableId(x.OtherTable().Id());
		});

		var source = filteredJoins === true ? self.filteredJoins() : self.Joins();
		return $.map(
			ko.mapping.toJS(source),
			function (x, i) {
				return {
					DataConnectionId: x.DataConnectionId,
					Id: x.Id ? x.Id : x.RelationId,
					TableId: x.TableId,
					TableName: x.JoinTable ? x.JoinTable.DisplayName : null,
					JoinedTableId: x.JoinedTableId,
					JoinedTableName: x.OtherTable ? x.OtherTable.DisplayName : null,
					JoinType: x.JoinType,
					FieldName: x.FieldName,
					JoinFieldName: x.JoinFieldName,
					JoinOrder: x.JoinOrder || 0,
					JoinConditions: (function () {
						var list = _.filter(ko.toJS(source[i].Conditions) || [], function (c) { return c.FieldName && c.JoinFieldName; });
						return list.length ? JSON.stringify(_.map(list, function (c) { return { TableId: x.TableId, FieldName: c.FieldName, JoinedTableId: x.JoinedTableId, JoinFieldName: c.JoinFieldName }; })) : null;
					})()
				};
			}
		);
	};

	self.ExportJoins = function () {
		var joinsToSave = self.getJoinsToSave(true);
		var message = joinsToSave.length < self.Joins().length
			? "Only filtered joins will be exported.\nDo you want to continue?"
			: "No filters applied. All joins will be exported.\nDo you want to continue?";

		bootbox.confirm({
			title: "Confirm Export",
			message: message,
			buttons: {
				cancel: {
					label: 'Cancel',
					className: 'btn-secondary'
				},
				confirm: {
					label: 'Export',
					className: 'btn-primary'
				}
			},
			callback: function (result) {
				if (result) {
					var exportJson = JSON.stringify(joinsToSave, null, 2);
					downloadJson(exportJson, 'Relations.json', 'application/json');
				}
			}
		});
	};

	self.SaveJoins = function () {
		var joinsToSave = self.getJoinsToSave(false);

		ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: options.saveRelationsUrl,
				model: JSON.stringify({
					account: self.keys.AccountApiKey,
					dataConnect: self.keys.DatabaseApiKey,
					relations: joinsToSave
				})
			})
		}).done(function (result) {
			self.isDirty(false);
			if (result == "Success") toastr.success("Changes saved successfully.");
		});
	};


	self.saveChanges = function (customOnly) {

		var tablesToSave = $.map(self.Tables.model(), function (x) {
			if (x.Selected() && (customOnly ? x.CustomTable() === true : x.CustomTable() === false)) {
				return x;
			}
		});

		if (tablesToSave.length == 0) {
			toastr.error("Please choose some tables and columns");
			return;
		}

		bootbox.confirm("Are you sure you would like to save the " + tablesToSave.length + " selected Table(s)?<br><b>Note: </b>This will make changes to your account that cannot be undone.", function (r) {
			if (r) {
				var savedNames = [];
				_.forEach(tablesToSave, function (e) {
					e.saveTable(self.keys.AccountApiKey, self.keys.DatabaseApiKey, true);
					savedNames.push(e.TableName());
				});

				toastr.success("Saved Tables:<br>" + savedNames.map(n => "- " + n).join("<br>"), "Tables Saved");
			}
		});

	}

	self.download = function (content, fileName, contentType) {
		var a = document.createElement("a");
		var file = new Blob([content], { type: contentType });
		a.href = URL.createObjectURL(file);
		a.download = fileName;
		a.click();
	}

	self.exportAll = function () {
		var tablesToSave = $.map(self.Tables.model(), function (x) {
			if (x.Selected()) {
				return ko.mapping.toJS(x, {
					'ignore': ["saveTable", "JoinTable"]
				})
			}
		});

		var joinsTosave = self.getJoinsToSave(false);

		var exportJson = JSON.stringify({
			tables: tablesToSave,
			joins: joinsTosave
		});

		var connection = _.filter(self.DataConnections(), function (i, e) { return e.DataConnectGuid == self.currentConnectionKey(); });
		self.download(exportJson, (connection.length > 0 ? connection[0].DataConnectName : 'dotnet-dataconnection-export') + '.json', 'text/plain');
	}

	self.importingFile = ko.observable(false);
	self.importCancel = function () {
		self.importingFile(false);
	}
	self.importFile = function (file) {
		var reader = new FileReader();
		reader.onload = function (event) {
			var importedData = JSON.parse(event.target.result);
			_.forEach(importedData.tables, function (e) {
				var tableMatch = _.filter(self.Tables.model(), function (x) {
					return x.TableName() && x.TableName().toLowerCase() == e.TableName.toLowerCase();
				});
				if (tableMatch.length > 0) {
					var match = tableMatch[0];
				} else {

				}
			});
			$('#import-file').val("");
		};
		reader.readAsText(file);
		self.importingFile(false);
	}

	function clearFileInput(target) {
		self.ManageTablesJsonFile.file(null);
		self.ManageTablesJsonFile.fileName('');
		document.getElementById(target).value = '';
	}

	self.ManageTablesJsonFile = {
		file: ko.observable(null),
		fileName: ko.observable(''),
		triggerTablesFileInput: function () {
			$('#tablesFileInputJson').click();
		},
		handleTablesFileSelect: function (data, event) {
			const selectedFile = event.target.files[0];
			if (selectedFile && (selectedFile.type === "application/json" || selectedFile.name.endsWith('.json'))) {
				self.ManageTablesJsonFile.file(selectedFile);
				self.ManageTablesJsonFile.fileName(selectedFile.name);
			} else {
				toastr.error('Only JSON files are allowed.');
				clearFileInput('tablesFileInputJson');
			}
		},
		uploadTablesFile: function () {
			const file = self.ManageTablesJsonFile.file();
			if (!file) {
				toastr.error('No JSON file selected for upload.');
				clearFileInput('tablesFileInputJson');
				return;
			}

			const reader = new FileReader();
			reader.onload = function (event) {
				let parsed;
				try {
					parsed = JSON.parse(event.target.result);
				} catch (e) {
					toastr.error('Invalid JSON file: ' + e.message);
					clearFileInput('tablesFileInputJson');
					return;
				}

				const tables = Array.isArray(parsed) ? parsed : [parsed];

				self.refreshAll().done(function () {
					const succeeded = [];
					const failed = [];
					const skipped = [];

					const finishImport = () => {
						self.refreshAll();
						$('#uploadTablesFileModal').modal('hide');
						clearFileInput('tablesFileInputJson');
						if (failed.length) {
							toastr.warning('Imported ' + succeeded.length + ', failed ' + failed.length + ': ' + failed.join(', '));
						} else {
							toastr.success('Imported ' + succeeded.length + ' tables successfully' + (skipped.length ? ' (skipped ' + skipped.length + ')' : '') + '.');
						}
					};

					const processNext = (index) => {
						if (index >= tables.length) {
							finishImport();
							return;
						}

						const table = tables[index];
						const tableName = table.TableName;

						if (Array.isArray(table.Columns)) {
							table.Columns.forEach(c => { c.Id = 0; });
						}

						table.Selected = true;
						const anySelected = _.some(table.Columns, c => c.Selected === true);
						if (!anySelected && Array.isArray(table.Columns)) {
							table.Columns.forEach(c => { c.Selected = true; });
						}

						const existingTable = _.find(self.Tables.model(), t => t.TableName() === tableName);

						const processAndSave = (existingId) => {
							table.Id = existingId || 0;
							const mapped = ko.mapping.fromJS(table);
							self.Tables.model.push(self.Tables.processTable(mapped));
							const newTable = self.Tables.model()[self.Tables.model().length - 1];

							newTable.saveTable(self.keys.AccountApiKey, self.keys.DatabaseApiKey, true)
								.then(success => {
									if (success) {
										succeeded.push(tableName);
									} else {
										failed.push(tableName);
										self.Tables.model.remove(newTable);
									}
									processNext(index + 1);
								})
								.catch(() => {
									failed.push(tableName);
									self.Tables.model.remove(newTable);
									processNext(index + 1);
								});
						};

						if (existingTable) {
							handleOverwriteConfirmation(tableName, function (action) {
								if (action === 'overwrite') {
									const existingId = existingTable.Id();
									self.Tables.model.remove(existingTable);
									processAndSave(existingId);
								} else {
									skipped.push(tableName);
									processNext(index + 1);
								}
							});
						} else {
							processAndSave(0);
						}
					};

					processNext(0);
				}).fail(function () {
					toastr.error('Failed to load current tables. Please try again.');
					clearFileInput('tablesFileInputJson');
				});
			};
			reader.onerror = function () {
				toastr.error('Error reading file.');
				clearFileInput('tablesFileInputJson');
			};
			reader.readAsText(file);

			function handleOverwriteConfirmation(tableName, callback) {
				bootbox.dialog({
					title: "Confirm Action",
					message: `A table/view with the name "${tableName}" already exists. What would you like to do?`,
					buttons: {
						cancel: {
							label: 'Skip',
							className: 'btn-secondary',
							callback: () => callback('cancel')
						},
						overwrite: {
							label: 'Overwrite',
							className: 'btn-primary',
							callback: () => callback('overwrite')
						}
					}
				});
			}
		}
	};

	self.ManageJoinsJsonFile = {
		file: ko.observable(null),
		fileName: ko.observable(''),
		triggerJoinsFileInput: function () {
			$('#joinsFileInputJson').click();
		},
		handleJoinsFileSelect: function (data, event) {
			const selectedFile = event.target.files[0];
			if (selectedFile && (selectedFile.type === "application/json" || selectedFile.name.endsWith('.json'))) {
				self.ManageJoinsJsonFile.file(selectedFile);
				self.ManageJoinsJsonFile.fileName(selectedFile.name);
			} else {
				toastr.error('Only JSON files are allowed.');
				clearFileInput('joinsFileInputJson');
			}
		},
		uploadJoinsFile: function () {
			const file = self.ManageJoinsJsonFile.file();
			if (!file) {
				toastr.error('No JSON file selected for upload.');
				clearFileInput('joinsFileInputJson');
				return;
			}
			let addedJoins = [];
			const reader = new FileReader();
			reader.onload = function (event) {
				try {
					const joins = JSON.parse(event.target.result);
					const allTables = self.Tables.model();

					const getTableByName = name =>
						allTables.find(t =>
							ko.unwrap(t.DisplayName) === name ||
							ko.unwrap(t.TableName) === name
						);

					joins.forEach(newItem => {

						// Always resolve table by NAME (ignore incoming Id)
						let table = getTableByName(newItem.TableName);
						let joinedTable = getTableByName(newItem.JoinedTableName);

						if (!table || !joinedTable) {
							toastr.warning(`Skipping join: table not found (${newItem.TableName} or ${newItem.JoinedTableName})`);
							return;
						}

						// Assign correct IDs from current schema
						newItem.TableId = ko.unwrap(table.Id);
						newItem.JoinedTableId = ko.unwrap(joinedTable.Id);

						// Check existing join by table + fields (NOT Id)
						let existingItem = self.Joins().find(item =>
							item.JoinTable().DisplayName() === newItem.TableName &&
							item.OtherTable().DisplayName() === newItem.JoinedTableName &&
							item.JoinFieldName() === newItem.JoinFieldName &&
							item.FieldName() === newItem.FieldName
						);

						if (existingItem) {
							if (newItem.JoinType) existingItem.JoinType(newItem.JoinType);
							if (newItem.Alias) existingItem.Alias(newItem.Alias);
							if (newItem.Relationship) existingItem.Relationship(newItem.Relationship);

							existingItem.isNew = true;
						} else {
							const added = self.setupJoin(newItem);
							added.isNew = true;
							self.Joins.push(added);
							addedJoins.push(added);
						}
					});

					self.isDirty(true);
					toastr.success('Joins imported in view. Please click "Save Joins" to apply.');
					$('#uploadJoinsFileModal').modal('hide');
					clearFileInput('joinsFileInputJson');

				} catch (e) {
					toastr.error('Invalid JSON file: ' + e.message);
					clearFileInput('joinsFileInputJson');
				}
			};
			reader.onerror = function () {
				toastr.error('Error reading file.');
				clearFileInput('joinsFileInputJson');
			};
			reader.readAsText(file);
		}
	};

	self.ManageStoredProceduresJsonFile = {
		file: ko.observable(null),
		fileName: ko.observable(''),
		triggerStoredProceduresFileInput: function () {
			$('#storedProceduresFileInputJson').click();
		},
		handleStoredProceduresFileSelect: function (data, event) {
			var selectedFile = event.target.files[0];
			if (selectedFile && (selectedFile.type === "application/json" || selectedFile.name.endsWith('.json'))) {
				self.ManageStoredProceduresJsonFile.file(selectedFile);
				self.ManageStoredProceduresJsonFile.fileName(selectedFile.name);
			} else {
				self.ManageStoredProceduresJsonFile.file(null);
				self.ManageStoredProceduresJsonFile.fileName('');
				toastr.error('Only JSON files are allowed.');
			}
		},
		uploadStoredProceduresFile: function () {
			var file = self.ManageStoredProceduresJsonFile.file();
			if (file != null) {
				var reader = new FileReader();
				reader.onload = function (event) {
					try {
						var Procedure = JSON.parse(event.target.result);
						var procName = Procedure.TableName;
						var procId = Procedure.Id;
						var procMatch = _.some(self.Procedures.savedProcedures(), function (e) {
							return e.TableName() === procName || e.Id() === procId;
						});
						if (procMatch) {
							handleOverwriteConfirmation(procName, function (action) {
								if (action === 'overwrite') {
									self.saveProcedure(procName, true, Procedure)
								} else {
									toastr.info('Upload canceled.');
								}
							});
							$('#uploadStoredProceduresFileModal').modal('hide');
						}
						else {
							Procedure.Id = 0;
							if (Array.isArray(Procedure.Columns)) {
								_.forEach(Procedure.Columns, function (col) { col.Id = 0; })
							}
							if (Array.isArray(Procedure.Parameters)) {
								_.forEach(Procedure.Parameters, function (param) { param.Id = 0; })
							}
							self.saveProcedure(procName, true, Procedure)
							$('#uploadStoredProceduresFileModal').modal('hide');
						}
						// Reset the file input and file name
						self.ManageStoredProceduresJsonFile.file(null);
						self.ManageStoredProceduresJsonFile.fileName('');
					} catch (e) {
						toastr.error('Invalid JSON file: ' + e.message);
					}
				};
				reader.onerror = function (event) {
					toastr.error('Error reading file.');
				};
				reader.readAsText(file);
				function handleOverwriteConfirmation(storedProcedure, callback) {
					bootbox.dialog({
						title: "Confirm Action",
						message: `A Stored Procedures Json with the name "${storedProcedure}" already exists. What would you like to do?`,
						buttons: {
							cancel: {
								label: 'Skip',
								className: 'btn-secondary',
								callback: function () {
									callback('cancel');
								}
							},
							overwrite: {
								label: 'Overwrite',
								className: 'btn-primary',
								callback: function () {
									callback('overwrite');
								}
							}
						}
					});
				}
			} else {
				toastr.error('No JSON file selected for upload.');
			}
		}
	};

	self.importStart = function () {
		self.importingFile(true);
	}

	self.manageAccess = {};
	self.reportsAndFolders = ko.observableArray([]);
	self.Folders = ko.observableArray([]);

	self.userSettingsData = {};

	self.setupManageAccess = function () {

		ajaxcall({ url: options.getUsersAndRoles }).done(function (data) {
			if (data.d) data = data.d;
			self.allRoles(data.userRoles)
			self.userSettingsData = data;
			self.audit.users(data.users || []);
			self.manageAccess = manageAccess(data);
		});


		self.loadReportsAndFolder();
	}

	self.loadReportsAndFolder = function () {

		var getReports = function () {
			return ajaxcall({
				type: 'POST',
				url: options.apiUrl,
				data: JSON.stringify({
					method: "/ReportApi/GetSavedReports",
					model: JSON.stringify({
						account: self.keys.AccountApiKey,
						dataConnect: self.keys.DatabaseApiKey,
						adminMode: true
					})
				})
			});
		};

		var getFolders = function () {
			return ajaxcall({
				type: 'POST',
				url: options.apiUrl,
				data: JSON.stringify({
					method: "/ReportApi/GetFolders",
					model: JSON.stringify({
						account: self.keys.AccountApiKey,
						dataConnect: self.keys.DatabaseApiKey,
						adminMode: true
					})
				})
			});
		};

		return $.when(getReports(), getFolders()).done(function (allReports, allFolders) {
			var setup = [];
			if (allFolders[0].d) { allFolders[0] = allFolders[0].d; }
			if (allReports[0].d) { allReports[0] = allReports[0].d; }

			// Full folder path so sub folders nest and same named folders stay distinguishable.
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
				_.forEach(folderReports, function (r) {
					r.userId = ko.observable(r.userId);
					r.viewOnlyUserId = ko.observable(r.viewOnlyUserId);
					r.deleteOnlyUserId = ko.observable(r.deleteOnlyUserId);
					r.userRole = ko.observable(r.userRole);
					r.viewOnlyUserRole = ko.observable(r.viewOnlyUserRole);
					r.deleteOnlyUserRole = ko.observable(r.deleteOnlyUserRole);
					r.clientId = ko.observable(r.clientId);
					r.changeAccess = ko.observable(false);
					r.changeAccess.subscribe(function (x) {
						if (x) {
							_.forEach(folderReports, function (f) {
								if (f !== r) {
									f.changeAccess(false);
								}
							});
							self.manageAccess.clientId(r.clientId());
							self.manageAccess.setupList(self.manageAccess.users, r.userId() || '');
							self.manageAccess.setupList(self.manageAccess.userRoles, r.userRole() || '');
							self.manageAccess.setupList(self.manageAccess.viewOnlyUserRoles, r.viewOnlyUserRole() || '');
							self.manageAccess.setupList(self.manageAccess.viewOnlyUsers, r.viewOnlyUserId() || '');
							self.manageAccess.setupList(self.manageAccess.deleteOnlyUserRoles, r.deleteOnlyUserRole() || '');
							self.manageAccess.setupList(self.manageAccess.deleteOnlyUsers, r.deleteOnlyUserId() || '');
						}
					});

					r.saveAccessChanges = function () {
						return ajaxcall({
							url: options.apiUrl,
							type: "POST",
							data: JSON.stringify({
								method: "/ReportApi/SaveReportAccess",
								model: JSON.stringify({
									adminMode: true,
									account: self.keys.AccountApiKey,
									dataConnect: self.keys.DatabaseApiKey,
									reportJson: JSON.stringify({
										Id: r.reportId,
										ClientId: self.manageAccess.clientId(),
										UserId: self.manageAccess.getAsList(self.manageAccess.users),
										ViewOnlyUserId: self.manageAccess.getAsList(self.manageAccess.viewOnlyUsers),
										DeleteOnlyUserId: self.manageAccess.getAsList(self.manageAccess.deleteOnlyUsers),
										UserRoles: self.manageAccess.getAsList(self.manageAccess.userRoles),
										ViewOnlyUserRoles: self.manageAccess.getAsList(self.manageAccess.viewOnlyUserRoles),
										DeleteOnlyUserRoles: self.manageAccess.getAsList(self.manageAccess.deleteOnlyUserRoles)
									})
								})
							})
						}).done(function (d) {
							if (d.d) d = d.d;
							toastr.success('Changes Saved Successfully');							
							r.changeAccess(false);
							r.userId(self.manageAccess.getAsList(self.manageAccess.users));
							r.viewOnlyUserId(self.manageAccess.getAsList(self.manageAccess.viewOnlyUsers));
							r.deleteOnlyUserId(self.manageAccess.getAsList(self.manageAccess.deleteOnlyUsers));
							r.userRole(self.manageAccess.getAsList(self.manageAccess.userRoles));
							r.viewOnlyUserRole(self.manageAccess.getAsList(self.manageAccess.viewOnlyUserRoles));
							r.deleteOnlyUserRole(self.manageAccess.getAsList(self.manageAccess.deleteOnlyUserRoles));
							r.clientId(self.manageAccess.clientId());
							//self.loadReportsAndFolder();
						});

					}
					r.isSelected = ko.observable(false);
				});
				var names = pathNames(x);
				var folderVm = {
					folderId: x.Id,
					folder: names[names.length - 1],
					folderPath: names.join(' › '),
					depth: names.length - 1,
					reports: folderReports,
					allReportsSelected: ko.observable(),
					selectAllReports: function () {
						_.forEach(folderReports, function (rep) {
							rep.isSelected(true);
						});
					},
					deselectAllReports: function () {
						_.forEach(folderReports, function (rep) {
							rep.isSelected(false);
						});
					}
				};
				folderVm.allReportsSelected.subscribe(function (value) {
					if (value) {
						folderVm.selectAllReports();
					} else {
						folderVm.deselectAllReports();
					}
				});
				setup.push(folderVm);
			});

			self.reportsAndFolders(_.sortBy(setup, 'folderPath'));
			var folders = _.sortBy(allFolders[0], function (f) { return pathNames(f).join(' › '); });
			_.forEach(folders, function (f) {
				var n = pathNames(f);
				f.FolderPath = n.join(' › ');
				f.Depth = n.length - 1;
			});
			_.forEach(folders, function (r) {
				r.UserId = ko.observable(r.UserId);
				r.ViewOnlyUserId = ko.observable(r.ViewOnlyUserId);
				r.DeleteOnlyUserId = ko.observable(r.DeleteOnlyUserId);
				r.UserRoles = ko.observable(r.UserRoles);
				r.ViewOnlyUserRoles = ko.observable(r.ViewOnlyUserRoles);
				r.DeleteOnlyUserRoles = ko.observable(r.DeleteOnlyUserRoles);
				r.ClientId = ko.observable(r.ClientId);
				r.changeFolderAccess = ko.observable(false);
				r.changeFolderAccess.subscribe(function (x) {
					if (x) {
						_.forEach(folders, function (f) {
							if (f !== r) {
								f.changeFolderAccess(false);
							}
						});
						self.manageAccess.clientId(r.ClientId());
						self.manageAccess.setupList(self.manageAccess.users, r.UserId() || '');
						self.manageAccess.setupList(self.manageAccess.userRoles, r.UserRoles() || '');
						self.manageAccess.setupList(self.manageAccess.viewOnlyUserRoles, r.ViewOnlyUserRoles() || '');
						self.manageAccess.setupList(self.manageAccess.viewOnlyUsers, r.ViewOnlyUserId() || '');
						self.manageAccess.setupList(self.manageAccess.deleteOnlyUserRoles, r.DeleteOnlyUserRoles() || '');
						self.manageAccess.setupList(self.manageAccess.deleteOnlyUsers, r.DeleteOnlyUserId() || '');
					}
				});
				r.saveFolderAccessChanges = function () {
					return ajaxcall({
						url: options.reportsApiUrl,
						data: {
							method: "/ReportApi/SaveFolderData",
							model: JSON.stringify({
								folderData: JSON.stringify({
									Id: r.Id,
									FolderName: r.FolderName,
									UserId: self.manageAccess.getAsList(self.manageAccess.users),
									ViewOnlyUserId: self.manageAccess.getAsList(self.manageAccess.viewOnlyUsers),
									DeleteOnlyUserId: self.manageAccess.getAsList(self.manageAccess.deleteOnlyUsers),
									UserRoles: self.manageAccess.getAsList(self.manageAccess.userRoles),
									ViewOnlyUserRoles: self.manageAccess.getAsList(self.manageAccess.viewOnlyUserRoles),
									DeleteOnlyUserRoles: self.manageAccess.getAsList(self.manageAccess.deleteOnlyUserRoles),
									ClientId: self.manageAccess.clientId(),
								}),
								adminMode: true
							})
						}
					}).done(function (d) {
						if (d.d) d = d.d;
						toastr.success('Changes Saved Successfully');
						r.UserId(self.manageAccess.getAsList(self.manageAccess.users));
						r.ViewOnlyUserId(self.manageAccess.getAsList(self.manageAccess.viewOnlyUsers));
						r.DeleteOnlyUserId(self.manageAccess.getAsList(self.manageAccess.deleteOnlyUsers));
						r.UserRoles(self.manageAccess.getAsList(self.manageAccess.userRoles));
						r.ViewOnlyUserRoles(self.manageAccess.getAsList(self.manageAccess.viewOnlyUserRoles));
						r.DeleteOnlyUserRoles(self.manageAccess.getAsList(self.manageAccess.deleteOnlyUserRoles));
						r.ClientId(self.manageAccess.clientId());
						r.changeFolderAccess(false);
						//self.loadReportsAndFolder();
					});

				}
				r.isSelected = ko.observable(false);
			});
			self.Folders(folders);
		});
	}
	self.searchQuery = ko.observable("");
	self.filteredReportsAndFolders = ko.computed(function () {
		const query = (self.searchQuery() || "").toLowerCase();
		return ko.utils.arrayMap(self.reportsAndFolders(), function (folder) {
			let filteredReports = ko.utils.arrayFilter(folder.reports, function (r) {
				const reportName = (r.reportName || "").toLowerCase();
				const reportDescription = (r.reportDescription || "").toLowerCase();
				return (
					reportName.includes(query) ||
					reportDescription.includes(query)
				);
			});
			if (!query) {
				filteredReports = folder.reports;
			}
			return {
				folderId: folder.folderId,
				folder: folder.folder,
				reports: filteredReports,
				hasMatch: filteredReports.length > 0,
				allReportsSelected: folder.allReportsSelected
			};
		});
	});
	self.anyReportSelected = ko.computed(function () {
		var folders = ko.unwrap(self.reportsAndFolders);
		for (var i = 0; i < folders.length; i++) {
			var reports = ko.unwrap(folders[i].reports);
			for (var j = 0; j < reports.length; j++) {
				if (ko.unwrap(reports[j].isSelected)) {
					return true;
				}
			}
		}
		return false;
	});
	self.openApplySecurityModal = function () {
		const selected = [];
		self.reportsAndFolders().forEach(folder => {
			if (folder.isSelected && folder.isSelected()) {
				selected.push(folder);
			}
			folder.reports.forEach(r => {
				if (r.isSelected && r.isSelected()) {
					selected.push(r);
				}
			});
		});
		if (selected.length === 0) {
			toastr.error("No reports or folders selected!");
			return;
		}
		self.selectedForSecurity = selected;
		const modal = new bootstrap.Modal(document.getElementById("applySecurityModal"));
		modal.show();
	};
	self.applySecurityToAll = function () {
		if (!self.selectedForSecurity || self.selectedForSecurity.length === 0) {
			toastr.error("No items selected to apply security!");
			return;
		}
		bootbox.confirm("Warning: This will update access for ALL selected reports. Are you sure you want to continue?", function (result) {
			if (result) {
				self.selectedForSecurity.forEach(r => {
					r.userId(self.manageAccess.getAsList(self.manageAccess.users));
					r.viewOnlyUserId(self.manageAccess.getAsList(self.manageAccess.viewOnlyUsers));
					r.deleteOnlyUserId(self.manageAccess.getAsList(self.manageAccess.deleteOnlyUsers));
					r.userRole(self.manageAccess.getAsList(self.manageAccess.userRoles));
					r.viewOnlyUserRole(self.manageAccess.getAsList(self.manageAccess.viewOnlyUserRoles));
					r.deleteOnlyUserRole(self.manageAccess.getAsList(self.manageAccess.deleteOnlyUserRoles));
					r.clientId(self.manageAccess.clientId());
					r.saveAccessChanges();
				});
				toastr.success("Security applied to all selected items!");
			}
		});
	};
	self.selectAllFiltered = function () {
		self.filteredReportsAndFolders().forEach(folder => {
			folder.reports.forEach(r => r.isSelected(true));
		});
	};
	self.deselectAllFiltered = function () {
		self.filteredReportsAndFolders().forEach(folder => {
			folder.reports.forEach(r => r.isSelected(false));
		});
	};
	self.exportFolderReportsManageAccessJson = function (folderId) {
		const FolderReportsJson = self.reportsAndFolders().filter(filter => filter.folderId === folderId) 
		const plainJson = ko.mapping.toJS(FolderReportsJson, {
			ignore: ["changeAccess", "isSelected"]
		})
		const exportJson = JSON.stringify(plainJson, null, 2);
		downloadJson(exportJson, `FolderReportsManageAccess_${FolderReportsJson[0].folder}.json` , 'application/json');
	};
	self.exportFolderManageAccessJson = function (folderId) {
		const FolderJson = self.Folders().filter(filter => filter.Id === folderId)
		const plainJson = ko.mapping.toJS(FolderJson, {
			ignore: ["changeAccess", "isSelected"]
		})
		const exportJson = JSON.stringify(plainJson, null, 2);
		downloadJson(exportJson, `FolderManageAccess_${FolderJson[0].FolderName}.json`, 'application/json');
	};
	self.exportFoldersReportJson = async function () {
		const selectedReports = [];

		const allReports = _.flatMap(self.reportsAndFolders(), function (folder) {
			return _.map(folder.reports, function (r) {
				return {
					reportId: r.reportId,
					reportName: r.reportName
				};
			});
		});

		await Promise.all(_.map(self.reportsAndFolders(), async function (folder) {
			const selectedInFolder = _.filter(folder.reports, function (r) {
				return r.isSelected && r.isSelected();
			});

			await Promise.all(_.map(selectedInFolder, async function (r) {
				try {
					const reportview = new reportViewModel({
						apiUrl: options.reportsApiUrl,
						runReportApiUrl: options.runReportApiUrl,
						reportWizard: options.reportWizard,
						lookupListUrl: options.lookupListUrl,
						userSettings: { currentUserId: options.currentUserId },
						savedReports: allReports
					});
					reportview.adminMode(true);

					const response = await reportview.LoadReport(r.reportId, true, '', true, false);
					const reportData = response && response.UseStoredProc === false
						? reportview.BuildReportData()
						: (await reportview.loadProcs(), reportview.BuildReportData());

					selectedReports.push({
						reportId: r.reportId,
						reportName: r.reportName,
						folder: folder.folder,
						data: reportData
					});
				} catch (err) {
					console.error(`Error exporting report ${r.reportName}:`, err);
					toastr.error(`Error exporting report: ${r.reportName}`);
				}
			}));
		}));

		if (selectedReports.length === 0) {
			toastr.error("No Reports selected!");
			return;
		}

		const exportJson = JSON.stringify(selectedReports, null, 2);
		downloadJson(exportJson, `SelectedReports.json`, 'application/json');
	};
	self.deleteSelectedItems = function () {
		const selectedFolders = [];
		const selectedReports = [];

		self.reportsAndFolders().forEach(folder => {
			if (folder.allReportsSelected() && folder.folderId > 0) {
				selectedFolders.push(folder);
			} else {
				folder.reports.forEach(r => {
					if (r.isSelected && r.isSelected()) {
						selectedReports.push({ folder: folder, report: r });
					}
				});
			}
		});

		if (selectedFolders.length === 0 && selectedReports.length === 0) {
			toastr.error("No folders or reports selected to delete!");
			return;
		}

		// Build a more descriptive confirmation message
		let message = `<div style="max-height:300px; overflow:auto;">`;
		message += `<p class="fw-bold">This action will permanently delete the following items and <u>cannot be undone</u>:</p>`;

		if (selectedFolders.length > 0) {
			message += `<p><strong>Folders to delete (Deleting folders will delete all the reports in the folder as well):</strong></p><ul>`;
			selectedFolders.forEach(f => {
				message += `<li><span class="fa fa-folder text-warning"></span> ${f.folder}</li>`;
			});
			message += `</ul>`;
		}

		const reportsNotInDeletedFolders = selectedReports.filter(item => {
			return !selectedFolders.some(f => f.folderId === item.folder.folderId);
		});

		if (reportsNotInDeletedFolders.length > 0) {
			message += `<p><strong>Reports to delete (${reportsNotInDeletedFolders.length}):</strong></p><ul>`;
			reportsNotInDeletedFolders.forEach(item => {
				message += `<li><span class="fa fa-file text-secondary"></span> ${item.report.reportName} <span class="text-muted small">(in folder: ${item.folder.folder})</span></li>`;
			});
			message += `</ul>`;
		}

		message += `<p class="text-danger fw-bold mb-0">Are you absolutely sure you want to proceed?</p></div>`;

		bootbox.dialog({
			title: "Confirm Delete",
			message: message,
			size: 'medium',
			buttons: {
				cancel: {
					label: 'Cancel',
					className: 'btn-secondary'
				},
				confirm: {
					label: 'Delete Permanently',
					className: 'btn-danger',
					callback: function () {
						const deletePromises = [];

						// Delete folders first
						selectedFolders.forEach(folder => {
							deletePromises.push(
								ajaxcall({
									url: options.reportsApiUrl,
									data: {
										method: "/ReportApi/DeleteFolder",
										model: JSON.stringify({ folderId: folder.folderId, adminMode: true })
									}
								})
							);
						});

						reportsNotInDeletedFolders.forEach(item => {
							deletePromises.push(
								ajaxcall({
									url: options.reportsApiUrl,
									data: {
										method: "/ReportApi/DeleteReport",
										model: JSON.stringify({ reportId: item.report.reportId, adminMode: true })
									}
								})
							);
						});

						$.when.apply($, deletePromises).done(function () {
							self.loadReportsAndFolder().done(function () {
								toastr.success("Selected folders and reports have been permanently deleted.");
							});
						});
					}
				}
			}
		});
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

					const distinctFolders = _.uniq(_.map(reports, function (r) {
						return r.folder || "Imported Reports";
					}));

					const folderPromises = [];

					distinctFolders.forEach(function (folderName) {
						let existingFolder = _.find(self.reportsAndFolders(), function (f) {
							return f.folder === folderName;
						});

						if (existingFolder) {
							folderPromises.push(Promise.resolve(existingFolder.folderId));
						} else {
							const p = ajaxcall({
								url: options.reportsApiUrl,
								data: {
									method: "/ReportApi/SaveFolderData",
									model: JSON.stringify({
										folderData: JSON.stringify({
											Id: 0,
											FolderName: folderName
										})
									})
								}
							}).done(function (d) {
								if (d.d) d = d.d;
								var folderVm = {
									folderId: d,
									folder: folderName,
									reports: [],
									allReportsSelected: ko.observable(),
									selectAllReports: function () {
										_.forEach([], function (rep) { rep.isSelected(true); });
									},
									deselectAllReports: function () {
										_.forEach([], function (rep) { rep.isSelected(false); });
									}
								};
								self.reportsAndFolders.push(folderVm);
								return d;
							});
							folderPromises.push(p);
						}
					});

					$.when.apply($, folderPromises).done(function () {
						importReportsInOrder(reports, function (report) {
							const folderName = report.folder || "Imported Reports";
							const matchFolder = _.find(self.reportsAndFolders(), f => f.folder === folderName);
							if (!matchFolder) return;

							const folderId = matchFolder.folderId;
							const reportName = report.reportName;
							const existingReport = _.find(matchFolder.reports, r => r.reportName === reportName);

							const importReport = function (action) {
								const reportview = new reportViewModel({
									apiUrl: options.reportsApiUrl,
									runReportApiUrl: options.runReportApiUrl,
									reportWizard: options.reportWizard,
									lookupListUrl: options.lookupListUrl,
									getSchemaFromSql: options.getSchemaFromSql,
									getTimeZonesUrl: options.getTimeZonesUrl,
									userSettings: self.userSettingsData || { currentUserId: options.currentUserId },
									dataFilters: (self.userSettingsData && self.userSettingsData.dataFilters) || {}
								});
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

								reportview.RunReport(true, true, false, report.data);
								return $.when(reportview.importRequest).then(function () {
									return { reportId: reportview.ReportID(), reportName: report.data.ReportName, folderName: folderName };
								});
							};

							if (existingReport) {
								const def = $.Deferred();
								handleOverwriteConfirmation(reportName, function (action) {
									if (action === 'cancel') def.resolve({ reportId: existingReport.reportId, reportName: existingReport.reportName, folderName: folderName });
									else importReport(action).then(def.resolve, def.reject);
								});
								return def.promise();
							}
							return importReport();
						}).done(function () {
							self.loadReportsAndFolder();
						});
					});

					self.ManageJsonFile.file(null);
					self.ManageJsonFile.fileName('');
					$('#uploadFileModal').modal('hide');
					$('#uploadFileModal input[type=file]').val('');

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

	self.exportFoldersJson = function () {
		const selected = self.Folders().filter(f => f.isSelected());
		if (selected.length === 0) {
			toastr.error("No folders selected!");
			return;
		}
		const plainJson = ko.mapping.toJS(selected, {
			ignore: ["changeFolderAccess", "isSelected"]
		})
		const exportJson = JSON.stringify(plainJson, null, 2);
		downloadJson(exportJson, `FolderManageAccess.json`, 'application/json');
	};
	self.selectAllFolders = function () {
		_.forEach(self.Folders(), function (f) {
			f.isSelected(true);
		});
	};
	self.deselectAllFolders = function () {
		_.forEach(self.Folders(), function (f) {
			f.isSelected(false);
		});
	};
	self.selectAllFolderReports = function () {
		_.forEach(self.reportsAndFolders(), function (folder) {
			_.forEach(folder.reports, function (rep) {
				rep.isSelected(true);
			});
		});
	};
	self.deselectAllFolderReports = function () {
		_.forEach(self.reportsAndFolders(), function (folder) {
			_.forEach(folder.reports, function (rep) {
				rep.isSelected(false);
			});
		});
	};
}
var ColumnModel = function (data) {
	var self = this;
	data = data || {};

	self.Id = ko.observable(data.Id || 0);
	self.ColumnName = ko.observable(data.ColumnName || '');
	self.DisplayName = ko.observable(data.DisplayName || '');
	self.Selected = ko.observable(
		data.Selected !== undefined ? data.Selected : true
	);
	self.DisplayOrder = ko.observable(data.DisplayOrder || 0);
	self.FieldType = ko.observable(data.FieldType || 'Varchar');
	self.PrimaryKey = ko.observable(data.PrimaryKey || false);
	self.ForeignKey = ko.observable(data.ForeignKey || false);
	self.AccountIdField = ko.observable(data.AccountIdField || false);
	self.DoNotDisplay = ko.observable(data.DoNotDisplay || false);
	self.ForeignTable = ko.observable(data.ForeignTable || null);
	self.ForeignJoin = ko.observable(data.ForeignJoin || 'Inner');
	self.ForeignKeyField = ko.observable(data.ForeignKeyField || null);
	self.ForeignValueField = ko.observable(data.ForeignValueField || null);
	self.ForeignFilterOnly = ko.observable(data.ForeignFilterOnly || false);
	self.ForceFilter = ko.observable(data.ForceFilter || false);
	self.ForceFilterForTable = ko.observable(data.ForceFilterForTable || false);
	self.RestrictedDateRange = ko.observable(data.RestrictedDateRange || null);
	self.RestrictedStartDate = ko.observable(data.RestrictedStartDate || null);
	self.RestrictedEndDate = ko.observable(data.RestrictedEndDate || null);
	self.AllowedRoles = ko.observableArray(data.AllowedRoles || []);
	self.ForeignParentKey = ko.observable(data.ForeignParentKey || false);
	self.ForeignParentTable = ko.observable(data.ForeignParentTable || null);
	self.ForeignParentApplyTo = ko.observable(data.ForeignParentApplyTo || null);
	self.ForeignParentKeyField = ko.observable(data.ForeignParentKeyField || null);
	self.ForeignParentValueField = ko.observable(data.ForeignParentValueField || null);
	self.ForeignParentRequired = ko.observable(data.ForeignParentRequired || false);
	self.JsonStructure = ko.observable(data.JsonStructure || null);
	self.isNew = ko.observable(self.Id() === 0);
};

var tablesViewModel = function (options, keys, previewData, activeTable) {
	var self = this;
	self.model = ko.mapping.fromJS(_.sortBy(options.model.Tables, ['TableName']));
	
	self.processTable = function (t) {
		t.editTableColumn = ko.observable();
		t.addNewColumn = function () {
			var activetable = activeTable();
			var newCol = new ColumnModel({
				ColumnId: 0,
				ColumnName: '',
				DisplayName: '',
				FieldType: 'Varchar'
			});
			ko.contextFor(document.getElementById('column-modal')).$data.selectColumn(newCol,false)
			$('#column-modal').modal('show');
		};
		t.saveColumn = function () {
			var col = t.editTableColumn();
			var table = activeTable();
			if (!col.ColumnName()) {
				alert("Column Name is required");
				return;
			}
			var duplicate = table.Columns().some(c =>
				c.ColumnName().toLowerCase() === col.ColumnName().toLowerCase()
			);
			if (duplicate && col.isNew()) {
				alert("Column already exists");
				return;
			}
			if (col.isNew()) {
				table.Columns.push(col);
				col.isNew(false);
			}
			$('#column-modal').modal('hide');
		};
		t.availableColumns = ko.computed(function () {
			const columns = [];

			ko.utils.arrayForEach(t.Columns(), function (col) {
				col.isNew = false;
				if (col.Id() > 0 && col.Selected()) {
					columns.push(col);
				}

				if (col.FieldType() === "Json" && col.Selected() && col.JsonStructure()) {
					let jsonFields = {};
					try {
						jsonFields = JSON.parse(col.JsonStructure());
					} catch (e) {
						return;
					}

					for (const key in jsonFields) {
						if (jsonFields.hasOwnProperty(key)) {
							columns.push({
								Id: -1,
								ColumnName: col.ColumnName() + "." + key,
								DisplayName: col.DisplayName() + " > " + key,
								ParentJsonColumn: col,
								FieldType: "JsonField"
							});
						}
					}
				}
			});

			return columns;
		});

		_.forEach(t.Columns(), function (e) {
			var tableMatch = _.filter(self.model(), function (x) { return x.TableName() == e.ForeignTable(); });
			e.JoinTable = ko.observable(tableMatch != null && tableMatch.length > 0 ? tableMatch[0] : null);
			e.JoinTable.subscribe(function (newValue) {
				e.ForeignTable(newValue.TableName());
			});

			tableMatch = _.filter(self.model(), function (x) { return x.TableName() == e.ForeignParentTable(); });
			e.ForeignJoinTable = ko.observable(tableMatch != null && tableMatch.length > 0 ? tableMatch[0] : null);
			e.ForeignJoinTable.subscribe(function (newValue) {
				e.ForeignParentTable(newValue.TableName());
			});

			e.restrictDateRangeFilter = ko.observable(e.RestrictedDateRange() != '' && e.RestrictedDateRange() != null);
			e.restrictDateRangeNumber = ko.observable(1);
			e.restrictDateRangeValue = ko.observable();

			if (e.restrictDateRangeFilter()) {
				var tokens = e.RestrictedDateRange().split(' ');
				e.restrictDateRangeNumber(tokens[0]);
				e.restrictDateRangeValue(tokens[1]);
			}

			e.restrictDateRangeFilter.subscribe(function (newValue) {
				if (!newValue) {
					e.RestrictedDateRange('');
				} else {
					e.RestrictedDateRange(e.restrictDateRangeNumber() + ' ' + e.restrictDateRangeValue());
				}
			});

			e.restrictDateRangeNumber.subscribe(function () {
				e.RestrictedDateRange(e.restrictDateRangeNumber() + ' ' + e.restrictDateRangeValue());
			});

			e.restrictDateRangeValue.subscribe(function () {
				e.RestrictedDateRange(e.restrictDateRangeNumber() + ' ' + e.restrictDateRangeValue());
			});

			e.JsonStructure.subscribe(function (newValue) {
				if (newValue) {
					try {
						var data = JSON.parse(newValue);
						if (typeof data !== 'object' || Array.isArray(data)) {
							toastr.error('Invalid JSON data. Please enter a valid JSON object (Arrays are not allowed)');
							e.JsonStructure('');

						}
					} catch (ex) {
						toastr.error('Invalid JSON format. Please enter a valid JSON object (Arrays are not allowed)');
						e.JsonStructure('')
					}
				}
			})

		});

		t.selectAllColumns = function (e) {
			_.forEach(t.Columns(), function (c) {
				c.Selected(true);
			});
		}

		t.unselectAllColumns = function (e) {
			_.forEach(t.Columns(), function (c) {
				c.Selected(false);
			});
		}

		t.Selected.subscribe(function (x) {
			if (x) {
				t.selectAllColumns();
				t.autoFormat();
			}
		});
		t.autoSort = function (e) {
			var sorted = t.Columns().slice().sort(function (a, b) {
				var nameA = a.DisplayName().toLowerCase();
				var nameB = b.DisplayName().toLowerCase();
				if (nameA < nameB) return -1;
				if (nameA > nameB) return 1;
				return 0;
			});
			_.forEach(sorted, function (col, index) {
				col.DisplayOrder(index + 1);
			});
			t.Columns(sorted);
		};
		t.autoFormat = function (e) {
			_.forEach(t.Columns(), function (c) {
				var displayName = c.DisplayName();
				displayName = displayName.replace(/_/g, ' ');

				// Split PascalCase into two separate words
				displayName = displayName.replace(/([a-z])([A-Z])/g, '$1 $2');

				// Capitalize the first letter of each word
				displayName = displayName.split(' ').map(function (word) {
					return word.charAt(0).toUpperCase() + word.slice(1);
				}).join(' ');

				c.DisplayName(displayName);
			});
		}

		t.exportTableJson = function () {

			if (!t) return toastr.warning('No table to export.');

			bootbox.confirm({
				title: "Confirm Export Table",
				message: `Export table "${t.TableName ? t.TableName() : ''}"?`,
				buttons: {
					cancel: { label: 'Cancel', className: 'btn-secondary' },
					confirm: { label: 'Export', className: 'btn-primary' }
				},
				callback: function (ok) {
					if (!ok) return;

					const exportObj = ko.mapping.toJS(t, {
						ignore: ["saveTable", "JoinTable", "ForeignJoinTable"]
					});

					downloadJson(
						JSON.stringify(exportObj, null, 2),
						`${t.TableName ? t.TableName() : 'Table'}.json`,
						'application/json'
					);

					toastr.success('Table schema exported.');
				}
			});
		};

		t.previewTable = function (apiKey, dbKey) {
			previewData(null);
			var sql = !t.CustomTable()
							? `SELECT TOP 100 * FROM ${(t.SchemaName() ? '['+t.SchemaName()+'].' : '')}[${t.TableName()}]`
							: t.CustomTableSql().replace(/^SELECT/, "SELECT TOP 100");
			
			return ajaxcall({
				url: options.getPreviewFromSqlUrl,
				type: "POST",
				data: JSON.stringify({
					value: sql,
					accountKey: keys.AccountApiKey,
					dataConnectKey: keys.DatabaseApiKey,
					dynamicColumns: false
				})
			}).done(function (result) {
				if (result.d) result = result.d;

				if (result.errorMessage) {
					toastr.error("Could not execute Query. Please check your query and try again. Error: " + result.errorMessage);
					return;
				}

				previewData(result.ReportData);
				$('#data-preview-modal').modal('show');
			});
		}

		t.deleteTable = function (apiKey, dbKey) {
			var e = ko.mapping.toJS(t, {
				'ignore': ["saveTable", "JoinTable", "ForeignJoinTable"]
			});
			bootbox.confirm("Are you sure you would like to delete Table '" + e.DisplayName + "'?", function (r) {
				if (r) {
					ajaxcall({
						url: options.apiUrl,
						type: 'POST',
						data: JSON.stringify({
							method: options.deleteTableUrl,
							model: JSON.stringify({
								account: apiKey,
								dataConnect: dbKey,
								tableId: e.Id
							})
						})
					}).done(function () {
						toastr.success("Deleted table " + e.DisplayName);
						t.Selected(false);
						activeTable(null);
						if (e.CustomTable) {
							self.model.remove(t);							
						}
					});
				}
			});
		}

		t.savedState = ko.observable(null);
		t.snapshotState = function () {
			var e = ko.mapping.toJS(t, { ignore: drDirtyIgnore });
			_.forEach(e.Columns || [], function (col) {
				if (!col.ForeignKey) {
					col.ForeignTable = null;
					col.ForeignKeyField = null;
					col.ForeignValueField = null;
				}
				if (!col.ForeignParentKey) {
					col.ForeignParentTable = null;
					col.ForeignParentApplyTo = null;
					col.ForeignParentKeyField = null;
					col.ForeignParentValueField = null;
				}
			});
			return ko.toJSON(e);
		};
		t.markClean = function () {
			t.savedState(t.snapshotState());
		};
		t.isDirty = ko.pureComputed(function () {
			var saved = t.savedState();
			return saved !== null && t.snapshotState() !== saved;
		});
		t.discardChanges = function () {
			var saved = t.savedState();
			if (saved === null) return;
			var plain = JSON.parse(saved);
			drRevertState(t, plain);
			drRevertState(t, plain);
			t.markClean();
		};

		t.saveTable = function (apiKey, dbKey, silent) {
			return new Promise(function (resolve, reject) {
				var e = ko.mapping.toJS(t, {
					'ignore': ["saveTable", "JoinTable", "ForeignJoinTable"]
				});

				if (!t.Selected()) {
					t.deleteTable(apiKey, dbKey);
					resolve(false); // table deleted
					return;
				}

				if (e.DynamicColumns) {
					e.Columns = [] 
				} else if (_.filter(e.Columns, function (x) { return x.Selected; }).length == 0) {
					toastr.error("Cannot save table " + e.DisplayName + ", no columns selected");
					resolve(false);
					return;
				}
				if (e.Columns) {
					_.each(e.Columns, function (col) {
						if (!col.ForeignJoin) col.ForeignJoin = 'Inner'; 
						if (!col.ForeignKey) {
							col.ForeignTable = null;
							col.ForeignKeyField = null;
							col.ForeignValueField = null;
						}
						if (!col.ForeignParentKey) {
							col.ForeignParentTable = null;
							col.ForeignParentApplyTo = null;
							col.ForeignParentKeyField = null;
							col.ForeignParentValueField = null;
						}
					});
				}
				ajaxcall({
					url: options.apiUrl,
					type: 'POST',
					data: JSON.stringify({
						method: options.saveTableUrl,
						model: JSON.stringify({
							account: apiKey,
							dataConnect: dbKey,
							table: e
						})
					})
				}).done(function (x) {
					if (x && x.d) x = x.d;
					if (x.success) {
						var isNew = !t.Id();
						if (x.tableId) t.Id(x.tableId);
						options.audit.saved('table', t.Id(), isNew);
						if (t.savedState() !== null) t.markClean();
						if (silent !== true) toastr.success("Saved table " + e.DisplayName);
						resolve(true);
					} else {
						toastr.error("Error saving table " + e.DisplayName);
						resolve(false);
					}
				}).fail(function () {
					toastr.error("Error saving table " + e.DisplayName);
					resolve(false);
				});
			});
		};

		t.SchemaName(t.SchemaName() ?? "");
		return t;
    }

	_.forEach(self.model(), function (t) {
		self.processTable(t);
		// t.Selected(false);
	});

	self.refresh = function (result) {
		options.audit.take('table', result.Tables);
		var sortedTables = _.sortBy(result.Tables, ['TableName']);
		var mdl = ko.mapping.fromJS(sortedTables)();
		
		_.forEach(mdl, function (t) {
			self.processTable(t);
			// t.Selected(false);
		});

		self.model(mdl);
	};

	self.exportTablesJson = function (customOnly) {
		const inCategory = t => customOnly ? t.CustomTable() : !t.CustomTable();
		const all = self.model().filter(inCategory);
		const filtered = self.filteredTables().filter(inCategory);
		const selected = filtered.filter(t => t.Selected());

		if (!selected.length) return toastr.warning('No tables to export.');

		const msg = filtered.length < all.length
			? `Exporting ${selected.length} selected tables (filtered: ${filtered.length} of ${all.length} total).`
			: `Exporting ${selected.length} selected of ${all.length} total tables.`;


		bootbox.confirm({
			title: "Confirm Export Tables",
			message: msg,
			buttons: {
				cancel: { label: 'Cancel', className: 'btn-secondary' },
				confirm: { label: 'Export', className: 'btn-primary' }
			},
			callback: ok => {
				if (!ok) return;
				const exportList = selected.map(t => ko.mapping.toJS(t, {
					ignore: ["saveTable", "JoinTable", "ForeignJoinTable"]
				}));
				downloadJson(JSON.stringify(exportList, null, 2),
					customOnly ? 'CustomTables.json' : 'Tables.json', 'application/json');
				toastr.success('Table schema exported.');
			}
		});
	};

	self.availableTables = ko.computed(function () {
		return _.filter(self.model(), function (e) {
			return e.Id() > 0 && e.Selected();
		});
	})

	self.tableFilter = ko.observable();

	self.filteredTables = ko.computed(function () {
		var filterText = self.tableFilter();
		if (filterText == null || filterText == '') {
			return self.model();
		}

		return _.filter(self.model(), function (e) {
			return e.TableName() && e.TableName().toLowerCase().indexOf(filterText.toLowerCase()) >= 0;
		})
	})

	self.clearTableFilter = function () {
		self.tableFilter('');
	}

	self.selectAll = function (customOnly) {
		_.forEach(self.model(), function (e) {
			if (customOnly ? e.CustomTable() === true : e.CustomTable() === false) {
				e.Selected(true);
			}
		});
	}

	self.unselectAll = function (customOnly) {
		_.forEach(self.model(), function (e) {
			if (customOnly ? e.CustomTable() === true : e.CustomTable() === false) {
				e.Selected(false);
			}
		});
	}	

	self.allSelected = function (customOnly) {
		var list = _.filter(self.model(), function (e) {
			return customOnly ? e.CustomTable() === true : e.CustomTable() === false;
		});
		return list.length > 0 && _.every(list, function (e) { return e.Selected(); });
	}

	self.toggleSelectAll = function (customOnly) {
		if (self.allSelected(customOnly)) { self.unselectAll(customOnly); } else { self.selectAll(customOnly); }
	}

	self.usedOnly = ko.observable(false);
	self.toggleShowAll = function () {
		self.usedOnly(!self.usedOnly());
	}

	self.columnSorted = function (args) {
		_.forEach(args.targetParent(), function (e, index) {
			e.DisplayOrder(index);
		});

	}
}

var reportUsage = {
	count: function (reports) { return reports.length + (reports.length === 1 ? ' report' : ' reports'); },
	list: function (reports) {
		return '<ul class="mb-0 overflow-auto" style="max-height: 240px;">' + _.map(reports, function (r) { return '<li>' + _.escape(r) + '</li>'; }).join('') + '</ul>';
	},
	confirm: function (o) {
		bootbox.dialog({
			title: o.title,
			message: o.message,
			buttons: {
				cancel: { label: 'Cancel', className: 'btn-secondary' },
				ok: { label: o.label, className: o.className, callback: o.confirm }
			}
		});
	}
};

var addListPaging = function (list) {
	list.pager = new pagerViewModel({ autoPage: true, pageSize: 10 });
	list.pager.totalRecords(list.filtered().length);
	list.filtered.subscribe(function (items) {
		list.pager.totalRecords(items.length);
		if (list.pager.currentPage() > list.pager.pages()) list.pager.currentPage(1);
	});
	list.search.subscribe(function () { list.pager.currentPage(1); });
	list.paged = ko.pureComputed(function () {
		var start = (list.pager.currentPage() - 1) * list.pager.pageSize();
		return list.filtered().slice(start, start + list.pager.pageSize());
	});
};

var proceduresViewModel = function (options) {
	var self = this;
	self.savedProcedures = ko.mapping.fromJS(options.model.Procedures, {
		'ignore': ["TableName"]
	});
	self.search = ko.observable('');
	self.filtered = ko.pureComputed(function () {
		var term = _.trim(self.search()).toLowerCase();
		return _.filter(self.savedProcedures(), function (p) { return !term || (ko.unwrap(p.TableName) || '').toLowerCase().indexOf(term) >= 0; });
	});
	addListPaging(self);

	self.tables = options.model.Tables;
	self.setupProcedure = function (p) {
		_.forEach(p.Parameters(), function (e) {
			var tableMatch = _.filter(self.tables, function (x) { return x.TableName == e.ForeignTable(); });
			e.JoinTable = ko.observable(tableMatch != null && tableMatch.length > 0 ? tableMatch[0] : null);
			e.JoinTable.subscribe(function (newValue) {
				e.ForeignTable(newValue.TableName);
			});

			e.ParameterValue.subscribe(function (x) {
				if (!x) {
					e.Hidden(false);
				}
			});
		});

		p.deleteTable = function (apiKey, dbKey) {
			var e = ko.mapping.toJS(p);

			bootbox.confirm("Are you sure you would like to delete Procedure '" + e.TableName + "'? <br><br>WARNING: Deleting the stored procedure will also delete all Reports using this Stored Proc.", function (r) {
				if (r) {
					ajaxcall({
						url: options.apiUrl,
						type: 'POST',
						data: JSON.stringify({
							method: options.deleteProcUrl,
							model: JSON.stringify({
								procId: e.Id,
								account: apiKey,
								dataConnect: dbKey
							})
						})
					}).done(function () {
						toastr.success("Deleted procedure " + e.TableName);
						self.savedProcedures.remove(p);
					});
				}
			});

			return;
		}
	}

	_.forEach(self.savedProcedures(), function (p) {
		self.setupProcedure(p);
	});

}

var validation = function () {
	var self = this;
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


	self.clearForm = function (formSelector) {
		var curInputs = $(formSelector).find("input, select, textarea"),
			isValid = true;

		$(".needs-validation").removeClass("was-validated");
		for (var i = 0; i < curInputs.length; i++) {
			$(curInputs[i]).removeClass("is-invalid");
		}

	};

	self.validateForm = function (formSelector) {
		var curInputs = $(formSelector).find("input, select, textarea"),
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

}

var customSqlModel = function (options, keys, tables, activeTable) {
	var self = this;
	self.customTableName = ko.observable();
	self.customSql = ko.observable();
	self.useAi = ko.observable(false);
	self.dynamicColumns = ko.observable(false);
	self.columnTranslation = ko.observable('{column}');
	self.dynamicValuesTableId = ko.observable();
	self.textQuery = new textQuery(options);
	self.selectedTable = null;
	var validator = new validation();
	self.addNewCustomSqlTable = function () {	
		self.selectedTable = null;
		self.textQuery.resetQuery();
		validator.clearForm('#custom-sql-modal');
		self.customTableName('');
		self.customSql('');
		$('#custom-sql-modal').modal('show');
	}

	self.viewCustomSql = function (e) {
		self.selectedTable = ko.mapping.toJS(e);
		self.textQuery.resetQuery();
		validator.clearForm('#custom-sql-modal');
		self.customTableName(e.TableName());
		self.customSql(e.CustomTableSql());
		self.dynamicColumns(e.DynamicColumns());
		self.columnTranslation(e.DynamicColumnTranslation());
		self.dynamicValuesTableId(e.DynamicValuesTableId());

		$('#custom-sql-modal').modal('show');
	}
	
	self.buildSqlUsingAi = function () {
		var queryText = document.getElementById("query-input").innerText;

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
			ajaxcall({
				url: options.apiUrl,
				data: {
					method: "/ReportApi/RunQueryAi",
					model: JSON.stringify({
						query: queryText,
						fieldIds: fieldIds.join(","),
						dontEncrypt: true
					})
				}
			}).done(function (result) {
				if (result.d) result = result.d;
				if (result.success === false) {
					toastr.error(result.message || 'Could not process this correctly, please try again');
					return;
				}

				self.customSql(beautifySql(result.sql, false));
			});
		});
	}

	self.beautifySql = function () {
		self.customSql(beautifySql(self.customSql(), false));
    }

	self.executeSql = function () {
		var valid = validator.validateForm('#custom-sql-modal');
		
		if (!self.customTableName()) {
			toastr.error("Custom Table Name is required");
			valid = false;
		}

		if (self.customTableName().indexOf(' ') > -1) {
			toastr.error("Custom Table Name cannot have spaces");
			valid = false;
		}

		if (!self.customSql() || self.customSql().toLowerCase().indexOf('select') != 0) {
			toastr.error("Custom SELECT SQL is required, and it must start with SELECT");
			valid = false;
		}

		if (self.dynamicColumns() && self.columnTranslation().indexOf('{column}') < 0) {
			toastr.error("You must use {column} in the code to use the dynamic column");
			valid = false;
		}

		if (self.dynamicColumns() && !self.dynamicValuesTableId()) {
			toastr.error("Please pick a table that contains dynamic column values");
			valid = false;
		}
		var matchTable = _.find(tables.model(), function (x) {
			return x.TableName() == self.customTableName() && (!self.selectedTable || self.selectedTable.Id != x.Id());
		});

		if (matchTable) {
			toastr.error("Table " + self.customTableName() + " already exists, please choose a different name.");
			valid = false;
        }

		if (!valid) {
			return false;
        }

		return ajaxcall({
			url: options.getSchemaFromSql,
			type: 'POST',
			data: JSON.stringify({
				value: self.customSql(),
				dynamicColumns: self.dynamicColumns(),
				accountKey: keys.AccountApiKey,
				dataConnectKey: keys.DatabaseApiKey
			})
		}).done(function (result) {
			if (result.d) result = result.d;

			if (result.errorMessage) {
				toastr.error("Could not execute Query. Please check your query and try again. Error: " + result.errorMessage);
				return;
			}
			
			if (!self.selectedTable) {
				result.TableName = self.customTableName();
				result.DisplayName = self.customTableName();
				result.DynamicColumns = self.dynamicColumns();
				result.DynamicColumnTranslation = self.columnTranslation() ? self.columnTranslation() : "{column}";
				result.DynamicValuesTableId = self.dynamicValuesTableId();
				var t = tables.processTable(ko.mapping.fromJS(result));				
				tables.model.push(t);
				activeTable(t);
			} else {
				var table = _.find(tables.model(), function (x) { return x.Id() == self.selectedTable.Id; });
				table.TableName(self.customTableName());
				table.CustomTableSql(self.customSql());
				table.DynamicColumns(self.dynamicColumns());
				table.DynamicColumnTranslation(self.columnTranslation() ? self.columnTranslation() : "{column}");
				table.DynamicValuesTableId(self.dynamicValuesTableId());

				_.forEach(result.Columns, function (c) {
					// if column id matches, update display name and data type, otherwise add it
					var column = _.find(table.Columns(), function (x) {
						return c.ColumnName.toLowerCase() == x.ColumnName().toLowerCase();
					});

					if (column) {
						column.DisplayName(c.DisplayName);
						column.FieldType(c.FieldType);
					} else {
						table.Columns.push(ko.mapping.fromJS(c));
					}
				});

				// remove all columns not in list
				const keep = _.map(result.Columns, function (c) {
					return c.ColumnName.toLowerCase();
				});

				table.Columns.remove(function (x) {
					return !_.includes(keep, x.ColumnName().toLowerCase());
				});
			}

			toastr.info("Query loaded successfully, please configure and then Save to add or update the custom table to commit changes");

			self.selectedTable = null;
			$('#custom-sql-modal').modal('hide');
		});

		return false;
    }
}

ko.bindingHandlers.columnHints = {
	init: function (element, valueAccessor) { valueAccessor()(element); }
};

var customFieldsModel = function (options, keys, tables) {
	var self = this;
	var tokenPattern = /\{([^{}]+?) > ([^{}]+?)\}/g;
	self.formats = ['String', 'Integer', 'Decimal', 'Currency'];
	self.fields = ko.observableArray([]);
	self.loading = ko.observable(false);
	self.search = ko.observable('');
	self.current = ko.observable(null);
	self.testResult = ko.observable(null);
	var saved = ko.observable('');

	function call(method, model) {
		return ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({ method: method, model: JSON.stringify(_.assign({ adminMode: true }, model)) })
		}).then(function (result) {
			if (result && result.d) result = result.d;
			if (result && result.result) result = result.result;
			return result || {};
		});
	}
	function sqlOf(field) {
		var settings = JSON.parse(field.fieldSettings || '{}');
		return decodeURIComponent((settings.customSqlField || {}).fieldSql || '');
	}
	function state() {
		var c = self.current();
		return c ? JSON.stringify([c.name(), c.description(), c.dataFormat(), c.decimalPlaces(), c.access.AllowedClients(), c.access.AllowedRoles(), c.sql()]) : '';
	}
	function list(value) {
		return _.uniq(_.filter(_.map((value || '').split(','), _.trim)));
	}
	function open(field) {
		field = field || {};
		self.testResult(null);
		var name = ko.observable(field.name || '');
		var access = {
			DisplayName: name,
			AllowedRoles: ko.observableArray(list(field.roles)),
			AllowedClients: ko.observableArray(list(field.clientId)),
			SavedClients: list(field.clientId)
		};
		access.ClientText = ko.pureComputed({
			read: function () { return access.AllowedClients().join(', '); },
			write: function (value) { access.AllowedClients(list(value)); }
		});
		self.current({
			id: field.id || 0,
			name: name,
			access: access,
			description: ko.observable(field.description || ''),
			dataFormat: ko.observable(field.dataFormat || 'String'),
			decimalPlaces: ko.observable(field.decimalPlaces == null ? '' : field.decimalPlaces),
			sql: ko.observable(sqlOf(field)),
			reports: field.reports || []
		});
		saved(state());
		self.showErrors(false);
	}
	self.isDirty = ko.pureComputed(function () { return !!self.current() && state() !== saved(); });
	self.editName = function () { setTimeout(function () { $('#custom-field-name').editable('show'); }, 0); };
	function ifClean(next) {
		if (!self.isDirty()) return next();
		bootbox.confirm('Discard the changes to this Custom Field?', function (ok) { if (ok) next(); });
	}

	self.tables = ko.pureComputed(function () {
		return _.sortBy(_.filter(tables.model(), function (t) { return t.Id() > 0; }), function (t) { return (t.DisplayName() || '').toLowerCase(); });
	});
	self.filtered = ko.pureComputed(function () {
		var q = (self.search() || '').toLowerCase();
		return _.filter(self.fields(), function (f) { return !q || (f.name + ' ' + (f.description || '')).toLowerCase().indexOf(q) >= 0; });
	});
	addListPaging(self);
	self.usageText = function (field) {
		var n = (field.reports || []).length;
		return n === 0 ? 'Not used in a report yet' : 'Used in ' + n + (n === 1 ? ' report' : ' reports');
	};

	self.load = function (selectId) {
		self.loading(true);
		return call('/ReportApi/GetSharedCustomFields', { includeUsage: true }).done(function (result) {
			_.forEach(result.fields, function (f) { options.audit.set('field', f.id, f.audit); });
			self.fields(result.fields || []);
			if (!selectId) return;
			var field = _.find(self.fields(), { id: selectId });
			if (field) open(field); else self.current(null);
		}).always(function () { self.loading(false); });
	};
	self.openTab = function () {
		if (!self.current()) self.load();
	};
	self.add = function () { ifClean(function () { open(); self.editName(); }); };
	self.select = function (field) {
		if (self.current() && self.current().id === field.id) return;
		ifClean(function () { open(field); });
	};
	self.cancel = function () { ifClean(function () { self.current(null); }); };

	self.allColumns = function () {
		return _.flatMap(self.tables(), function (t) {
			return _.map(_.filter(t.Columns(), function (c) { return c.Id() > 0 && c.Selected(); }), function (c) {
				return { table: t.DisplayName(), column: c.DisplayName(), type: ko.unwrap(c.FieldType) };
			});
		});
	};
	var hints = null;
	self.setupHints = function (element) {
		hints = hints || new columnHints({
			suffix: '',
			find: function (query, callback, box) {
				callback(/^[^{]*\}/.test(box.value.slice(box.selectionEnd)) && columnHints.wordBefore(box.value.slice(0, box.selectionEnd)).charAt(0) === '{' ? [] : self.allColumns());
			},
			selectTemplate: function (item) { return item ? item.original.value : null; }
		});
		hints.attach(element);
		ko.utils.domNodeDisposal.addDisposeCallback(element, function () { hints.hideMenu(); });
	};

	self.accessText = function (access, tenantLabel, tenants) {
		var parts = [];
		if (access.AllowedRoles().length) parts.push('Roles: ' + access.AllowedRoles().join(', '));
		if (access.AllowedClients().length) parts.push(tenantLabel + ': ' + _.map(access.AllowedClients(), function (id) { return (_.find(tenants, { id: id }) || { text: id }).text; }).join(', '));
		return parts.length ? parts.join(' | ') : 'Everyone has access';
	};

	self.resolve = function (sql) {
		var used = [], missing = [];
		var text = sql.replace(tokenPattern, function (token, tableName, columnName) {
			var column = null;
			var table = _.find(self.tables(), function (t) {
				if (t.DisplayName() !== tableName && t.TableName() !== tableName) return false;
				column = _.find(t.Columns(), function (c) { return c.Id() > 0 && (c.DisplayName() === columnName || c.ColumnName() === columnName); });
				return !!column;
			});
			if (!table) { missing.push(token); return token; }
			if (used.indexOf(table) < 0) used.push(table);
			return self.tableSql(table) + '.[' + column.ColumnName() + ']';
		});
		return { sql: text, tables: used, missing: _.uniq(missing) };
	};
	self.tableSql = function (table) {
		return (table.SchemaName() && !table.CustomTable() ? '[' + table.SchemaName() + '].' : '') + '[' + table.TableName() + ']';
	};

	self.showErrors = ko.observable(false);
	self.nameMissing = ko.pureComputed(function () { return self.showErrors() && !!self.current() && !_.trim(self.current().name()); });
	self.sqlMissing = ko.pureComputed(function () { return self.showErrors() && !!self.current() && !_.trim(self.current().sql()); });

	function check(saving) {
		var c = self.current();
		if (!_.trim(c.sql()) || (saving && !_.trim(c.name()))) {
			self.showErrors(true);
			if (saving && !_.trim(c.name())) self.editName();
			return null;
		}
		var resolved = self.resolve(self.current().sql());
		if (resolved.missing.length) {
			toastr.error('Could not find ' + _.escape(resolved.missing.join(', ')) + '. Please check the table and column names.');
			return null;
		}
		return resolved;
	}

	self.formatValue = function (value, format, decimalPlaces) {
		if (value === null || value === undefined || value === '') return '(blank)';
		if ((format !== 'Decimal' && format !== 'Currency') || isNaN(value)) return String(value);
		var places = _.trim(decimalPlaces) === '' || isNaN(decimalPlaces) ? 2 : Math.abs(decimalPlaces);
		return (format === 'Currency' ? '$' : '') + Number(value).toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places });
	};

	self.test = function () {
		var c = self.current();
		self.testResult(null);
		var resolved = check();
		if (!resolved) return;
		if (resolved.tables.length > 1) {
			toastr.info('Test works with columns from one table. To check this field, save it and add it to a report that uses these tables.');
			return;
		}
		var table = resolved.tables[0];
		var from = !table ? '' : ' FROM ' + (table.CustomTable() ? '(' + table.CustomTableSql() + ') AS ' + self.tableSql(table) : self.tableSql(table));
		return ajaxcall({
			url: options.getPreviewFromSqlUrl,
			type: 'POST',
			data: JSON.stringify({
				value: 'SELECT TOP 100 ' + resolved.sql + ' AS [Result]' + from,
				accountKey: keys.AccountApiKey,
				dataConnectKey: keys.DatabaseApiKey,
				dynamicColumns: false
			})
		}).done(function (result) {
			if (result.d) result = result.d;
			var error = result.Exception || result.errorMessage || (result.HasError ? 'The expression returned an error.' : '');
			var rows = ((result.ReportData || {}).Rows || []);
			self.testResult({
				name: self.current() ? self.current().name() : '',
				error: error,
				values: _.map(rows, function (r) { return self.formatValue(r.Items[0].Value, c.dataFormat(), c.decimalPlaces()); })
			});
			$('#custom-field-preview-modal').modal('show');
		});
	};

	self.save = function () {
		if (!check(true)) return;
		var c = self.current();
		var sql = encodeURIComponent(c.sql().trim());
		var hasDecimals = c.dataFormat() === 'Decimal' || c.dataFormat() === 'Currency';
		var model = {
			id: c.id,
			name: c.name().trim(),
			description: c.description(),
			dataFormat: c.dataFormat(),
			decimalPlaces: hasDecimals && c.decimalPlaces() !== '' ? c.decimalPlaces() : null,
			fieldClientId: c.access.AllowedClients().join(','),
			fieldRoles: c.access.AllowedRoles().join(','),
			fieldSettings: JSON.stringify({
				formulaType: 'sql',
				customSqlField: { selectedField: null, selectedFieldTableId: null, selectedSqlFunction: 'Other', inputValue: '', fieldSql: sql, customSQL: sql, conditions: [], elseCase: '' }
			})
		};
		if (!c.id) return submit(model);
		return usage(c.id).then(function (field) {
			var reports = field.reports || [];
			if (!reports.length) return submit(model);
			reportUsage.confirm({
				title: 'Save Custom Field',
				message: '<p>This Custom Field is used in ' + reportUsage.count(reports) + '. Saving will update ' + (reports.length === 1 ? 'it' : 'all of them') + '. Are you sure you would like to continue?</p>' + reportUsage.list(reports),
				label: 'Save',
				className: 'btn-primary',
				confirm: function () { submit(model); }
			});
		});
	};

	function submit(model) {
		return call('/ReportApi/SaveSharedCustomField', model).done(function (result) {
			if (!result.id) { toastr.error(_.escape(result.Message || result.message || 'Could not save the Custom Field')); return; }
			toastr.success('Custom Field saved');
			self.load(result.id);
		});
	}
	function usage(id) {
		return call('/ReportApi/GetSharedCustomFields', { includeUsage: true }).then(function (result) {
			if (!result.fields) {
				toastr.error(_.escape(result.Message || result.message || 'Could not check which reports use this Custom Field'));
				return $.Deferred().reject().promise();
			}
			return _.find(result.fields, { id: id }) || {};
		});
	}
	self.remove = function (field) {
		return usage(field.id).then(function (current) {
			var reports = current.reports || [], onlyColumnIn = current.onlyColumnIn || [];
			if (onlyColumnIn.length) {
				bootbox.alert({
					title: 'Delete Custom Field',
					message: '<p>This Custom Field cannot be deleted because it is the only column in ' + reportUsage.count(onlyColumnIn) + '. Add another column or delete the ' + (onlyColumnIn.length === 1 ? 'report' : 'reports') + ' first.</p>' + reportUsage.list(onlyColumnIn)
				});
				return;
			}
			if (!reports.length) {
				bootbox.confirm("Are you sure you would like to delete the Custom Field '" + _.escape(ko.unwrap(field.name)) + "'?", function (ok) { if (ok) submitDelete(field.id, false); });
				return;
			}
			reportUsage.confirm({
				title: 'Delete Custom Field',
				message: '<p>This Custom Field is used in ' + reportUsage.count(reports) + ' and will be removed from ' + (reports.length === 1 ? 'it' : 'all of them') + '. This cannot be undone. Are you sure you would like to delete it?</p>' + reportUsage.list(reports),
				label: 'Delete',
				className: 'btn-danger',
				confirm: function () { submitDelete(field.id, true); }
			});
		});
	};
	function submitDelete(id, removeFromReports) {
		return call('/ReportApi/DeleteSharedCustomField', { id: id, removeFromReports: removeFromReports }).done(function (result) {
			if (!result.success) { toastr.error(_.escape(result.Message || result.message || 'Could not delete the Custom Field')); return; }
			toastr.success('Custom Field deleted');
			if (self.current() && self.current().id === id) self.current(null);
			self.load();
		});
	}
}

// The Workspace's database connection, saved in appsettings.dotnetreport.json on this server
var dbConnectionViewModel = function (options) {
	var self = this;
	var dbconfig = options.model.DbConfig || {};
	var validator = new validation();

	self.types = [
		{ value: 'MS SQL', text: 'MS SQL' },
		{ value: 'MySQL', text: 'MySQL' },
		{ value: 'PostgreSql', text: 'PostgreSQL' },
		{ value: 'Oracle', text: 'Oracle' },
		{ value: 'Informix', text: 'Informix' },
		{ value: 'OleDB', text: 'OleDB / Others' }
	];
	self.typeText = function (value) {
		var match = _.find(self.types, function (t) { return (t.value || '').toLowerCase() === (value || '').toLowerCase(); });
		return match ? match.text : value;
	};

	self.DatabaseType = ko.observable(dbconfig.DatabaseType || 'MS SQL');
	self.DatabaseHost = ko.observable(dbconfig.DatabaseHost || '');
	self.DatabasePort = ko.observable(dbconfig.DatabasePort || '');
	self.DatabaseName = ko.observable(dbconfig.DatabaseName || '');
	self.ProviderName = ko.observable(dbconfig.ProviderName || '');
	self.Username = ko.observable(dbconfig.Username || '');
	self.Password = ko.observable('');
	self.HasPassword = ko.observable(dbconfig.HasPassword === 'true');
	self.AuthenticationType = ko.observable(dbconfig.AuthenticationType || 'Username');
	self.ConnectionType = ko.observable(dbconfig.ConnectionType || 'Key');
	self.ConnectionKey = ko.observable(dbconfig.ConnectionKey || '');

	// What is saved now, shown on the Workspace card
	self.savedType = ko.observable(dbconfig.DatabaseType || '');
	self.savedConnectionType = ko.observable(dbconfig.ConnectionType || '');
	self.savedConnectionKey = ko.observable(dbconfig.ConnectionKey || '');
	self.savedHost = ko.observable(dbconfig.DatabaseHost || '');
	self.savedPort = ko.observable(dbconfig.DatabasePort || '');
	self.savedName = ko.observable(dbconfig.DatabaseName || '');
	self.savedAuth = ko.observable(dbconfig.AuthenticationType || '');
	self.savedUsername = ko.observable(dbconfig.Username || '');
	self.savedServer = ko.observable(dbconfig.ConnectedServer || '');
	self.savedDatabase = ko.observable(dbconfig.ConnectedDatabase || '');

	self.open = function () {
		self.Password('');
		$('#connection-setup-modal').modal('show');
	};

	var post = function (apiKey, dbKey, testOnly) {
		if (!validator.validateForm('#connection-setup-modal')) return;
		return ajaxcall({
			url: options.updateDbConnectionUrl,
			type: 'POST',
			data: JSON.stringify({
				account: apiKey,
				dataConnect: dbKey,
				dbType: self.DatabaseType(),
				connectionType: self.ConnectionType(),
				connectionKey: self.ConnectionKey() || '',
				providerName: self.ProviderName() || '',
				dbServer: self.DatabaseHost() || '',
				dbPort: self.DatabasePort() || '',
				dbName: self.DatabaseName() || '',
				dbUsername: self.Username() || '',
				dbPassword: self.Password() || '',
				dbAuthType: self.AuthenticationType(),
				testOnly: testOnly === true
			})
		}).done(function (response) {
			if (!response || !response.success) {
				toastr.error((response && response.message) || 'Could not connect to the database');
				return;
			}
			toastr.success(response.message);
			if (testOnly) return;

			self.savedType(self.DatabaseType());
			self.savedConnectionType(self.ConnectionType());
			self.savedConnectionKey(self.ConnectionKey());
			self.savedHost(self.DatabaseHost());
			self.savedPort(self.DatabasePort());
			self.savedName(self.DatabaseName());
			self.savedAuth(self.AuthenticationType());
			self.savedUsername(self.Username());
			self.savedServer(response.connectedServer || '');
			self.savedDatabase(response.connectedDatabase || '');
			if (self.Password()) self.HasPassword(true);
			self.Password('');
			$('#connection-setup-modal').modal('hide');
		});
	};
	self.test = function (apiKey, dbKey) { return post(apiKey, dbKey, true); };
	self.save = function (apiKey, dbKey) { return post(apiKey, dbKey, false); };
};

var settingPageViewModel = function (options) {
	var self = this;
	var dbConfig = options.model.DbConfig || {};
	var validator = new validation();
	var apiKey = options.model.AccountApiKey;
	var dbKey = options.model.DatabaseApiKey;

	self.backendApiUrl = ko.observable("");
	self.emailServer = ko.observable("");
	self.emailPort = ko.observable("");
	self.emailUsername = ko.observable("");
	self.emailPassword = ko.observable("");
	self.emailName = ko.observable("");
	self.emailAddress = ko.observable("");
	self.emailProvider = ko.observable("smtp");
	self.emailEnableSsl = ko.observable(false);
	self.sendGridApiKey = ko.observable("");
	self.testEmailTo = ko.observable("");
	self.selectedAppTheme = ko.observable();
	self.selectedTimeZone = ko.observable();
	self.useClientIdInAdmin = ko.observable(false);
	self.useSqlBuilderInAdminMode = ko.observable(false);
	self.useSqlCustomField = ko.observable(true);
	self.noFolders = ko.observable(false);
	self.noDefaultFolder = ko.observable(false);
	self.showEmptyFolders = ko.observable(false);
	self.allowUsersToManageFolders = ko.observable(true);
	self.allowUsersToCreateReports = ko.observable(true);
	self.allowUsersToCreateDashboards = ko.observable(true);
	self.useAltPdf = ko.observable(false);
	self.altPdfRowLimit = ko.observable(100);
	self.applyExportRowLimit = ko.observable(false);
	self.exportRowLimit = ko.observable(10000);
	self.exportRowLimitMode = ko.observable('warn');
	self.useAltPivot = ko.observable(false);
	self.dontXmlExport = ko.observable(false);
	self.dontWordExport = ko.observable(false);
	self.usePromptBuilder = ko.observable(true);
	self.showPageSize = ko.observable(false);
	self.showImportExport = ko.observable(false);
	self.licenseType = ko.observable(null);
	self.isEnterprise = ko.observable(false);
	self.canCopyReport = ko.observable(true);
	self.useFunctions = ko.observable(false);
	self.functionsEnabled = ko.observable(false);
	self.showScheduling = ko.observable(true);
	self.showDesignerHints = ko.observable(true);
	self.defaultDateFormat = ko.observable('United States');
	self.dateFormatOptions = ['United States', 'United Kingdom', 'New Zealand', 'France', 'German', 'Spanish', 'Chinese'];
	self.aiProvider = ko.observable('');
	self.aiApiKey = ko.observable('');
	self.aiApiKeyChanged = false;
	self.aiModel = ko.observable('');
	self.aiEnabled = ko.observable(false);
	// Users & Roles source ('code' | 'portal') + client/tenant catalog and its display label
	self.userSource = ko.observable('code');
	// How users sign in ('embedded' | 'standalone' | 'sso'). Informational: the behaviour comes from code.
	self.loginMode = ko.observable('embedded');
	self.clientIdLabel = ko.observable('Client Id');
	self.clientIds = ko.observableArray([]);
	// Sync aiEnabled with aiProvider for backward compatibility
	self.aiEnabled.subscribe(function (enabled) {
		if (enabled && !self.aiProvider()) {
			self.aiProvider('dotnetreport'); // Use our managed AI service
		} else if (!enabled) {
			self.aiProvider('');
		}
	});

	self.appThemes = ko.observableArray([
		{ name: 'Default', value: 'default' },
		{ name: 'Dark', value: 'dark' },
		{ name: 'Serenity', value: 'teal' },
		{ name: 'Flatly', value: 'flatly' },
		{ name: 'Lumen', value: 'lumen' },
		{ name: 'Monotone', value: 'monotone' },
		{ name: 'Morph', value: 'morph' },
		{ name: 'Quartz', value: 'quartz' },
		{ name: 'Sandstone', value: 'sandstone' },
		{ name: 'Sketchy', value: 'sketchy' },
		{ name: 'Solar', value: 'solar' }
	]);
	// Define an observable array to hold the list of timezones
	self.timeZones = ko.observableArray([
		{ displayName: '(UTC-11:00) Pacific/Midway', value: -11 },
		{ displayName: '(UTC-10:00) Pacific/Honolulu', value: -10 },
		{ displayName: '(UTC-9:00) America/Anchorage', value: -9 },
		{ displayName: '(UTC-8:00) America/Los_Angeles', value: -8 },
		{ displayName: '(UTC-7:00) America/Denver', value: -7 },
		{ displayName: '(UTC-6:00) America/Chicago', value: -6 },
		{ displayName: '(UTC-5:00) America/New_York', value: -5 },
		{ displayName: '(UTC-4:30) America/Caracas', value: -4.5 },
		{ displayName: '(UTC-4:00) America/Halifax', value: -4 },
		{ displayName: '(UTC-3:00) America/Sao_Paulo', value: -3 },
		{ displayName: '(UTC-3:30) America/St_Johns', value: -3.5 },
		{ displayName: '(UTC-3:00) America/Argentina/Buenos_Aires', value: -3 },
		{ displayName: '(UTC-2:00) Atlantic/South_Georgia', value: -2 },
		{ displayName: '(UTC-1:00) Atlantic/Azores', value: -1 },
		{ displayName: '(UTC-1:00) Atlantic/Cape_Verde', value: -1 },
		{ displayName: '(UTC+0:00) Africa/Casablanca', value: 0 },
		{ displayName: '(UTC+0:00) Europe/London', value: 0 },
		{ displayName: '(UTC+1:00) Europe/Paris', value: 1 },
		{ displayName: '(UTC+2:00) Europe/Istanbul', value: 2 },
		{ displayName: '(UTC+2:00) Africa/Johannesburg', value: 2 },
		{ displayName: '(UTC+2:00) Asia/Damascus', value: 2 },
		{ displayName: '(UTC+2:00) Asia/Amman', value: 2 },
		{ displayName: '(UTC+2:00) Asia/Beirut', value: 2 },
		{ displayName: '(UTC+2:00) Asia/Jerusalem', value: 2 },
		{ displayName: '(UTC+3:00) Asia/Riyadh', value: 3 },
		{ displayName: '(UTC+3:30) Asia/Tehran', value: 3.5 },
		{ displayName: '(UTC+4:00) Asia/Dubai', value: 4 },
		{ displayName: '(UTC+4:00) Asia/Baku', value: 4 }
	]);
	self.saveAppSettings = function () {

		if (this.isValidforAppSetting()) {
			var savedFunctions = self.isEnterprise() ? !!self.useFunctions() : false;
			return ajaxcall({
				url: options.apiUrl,
				type: 'POST',
				data: JSON.stringify({
					method: options.saveAppSettingUrl,
					model: JSON.stringify({
						account: apiKey,
						dataConnect: dbKey,
						settings: JSON.stringify({
							backendApiUrl: self.backendApiUrl() || '',
							useClientIdInAdmin: self.useClientIdInAdmin(),
							useSqlBuilderInAdminMode: self.useSqlBuilderInAdminMode(),
							useSqlCustomField: self.useSqlCustomField(),
							noFolders: self.noFolders(),
							noDefaultFolder: self.noDefaultFolder(),
							showEmptyFolders: self.showEmptyFolders(),
							allowUsersToManageFolders: self.allowUsersToManageFolders(),
							allowUsersToCreateReports: self.allowUsersToCreateReports(),
							allowUsersToCreateDashboards: self.allowUsersToCreateDashboards(),
							useAltPdf: self.useAltPdf(),
							altPdfRowLimit: Math.min(1000, Math.max(1, parseInt(self.altPdfRowLimit()) || 100)),
							exportRowLimit: self.applyExportRowLimit() ? Math.max(1, parseInt(self.exportRowLimit()) || 10000) : 0,
							exportRowLimitMode: self.exportRowLimitMode() === 'block' ? 'block' : 'warn',
							useAltPivot: self.useAltPivot(),
							dontXmlExport: self.dontXmlExport(),
							dontWordExport: self.dontWordExport(),
							usePromptBuilder: self.usePromptBuilder(),
							showPageSize: self.showPageSize(),
							showImportExport: self.showImportExport(),
							canCopyReport: self.canCopyReport(),
							useFunctions: savedFunctions,
							showScheduling: self.showScheduling(),
								showDesignerHints: self.showDesignerHints(),
								defaultDateFormat: self.defaultDateFormat(),
								aiProvider: self.aiProvider(),
								aiApiKey: self.aiApiKeyChanged ? self.aiApiKey() : undefined,
								aiModel: self.aiModel(),
								aiEnabled: self.aiEnabled()
						})
					})
				})
			}).done(function (response) {
				if (response) {
					if (response.success) {
						self.functionsEnabled(savedFunctions);
						toastr.success('Account Settings Updated');
					} else {
						toastr.error(response.message);
					}
				} else {
					toastr.error('Error Saving Settings');
					return false;
				}
			});
		};

	}
	self.getAppSettings = function () {

		return ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({
				method: "/ReportApi/GetAccountSettings",
				model: "{}"
			})
		}).done(function (response) {

			if (response) {
				var settings = response; // Assuming the response contains the settings object
				self.backendApiUrl(settings.backendApiUrl);
				self.selectedAppTheme(settings.appThemes);
				self.selectedTimeZone(settings.timeZone);

				self.useClientIdInAdmin(settings.useClientIdInAdmin);
				self.useSqlBuilderInAdminMode(settings.useSqlBuilderInAdminMode);
				self.useSqlCustomField(settings.useSqlCustomField);
				self.noFolders(settings.noFolders);
				self.noDefaultFolder(settings.noDefaultFolder);
				self.showEmptyFolders(settings.showEmptyFolders);
				self.allowUsersToManageFolders(settings.allowUsersToManageFolders === false ? false : true);
				self.allowUsersToCreateReports(settings.allowUsersToCreateReports === false ? false : true);
				self.allowUsersToCreateDashboards(settings.allowUsersToCreateDashboards === false ? false : true);
				self.useAltPdf(settings.useAltPdf);
				self.altPdfRowLimit(settings.altPdfRowLimit || 100);
				self.applyExportRowLimit((parseInt(settings.exportRowLimit) || 0) > 0);
				self.exportRowLimit(parseInt(settings.exportRowLimit) || 10000);
				self.exportRowLimitMode(settings.exportRowLimitMode === 'block' ? 'block' : 'warn');
				self.useAltPivot(settings.useAltPivot);
				self.dontXmlExport(settings.dontXmlExport);
				self.dontWordExport(settings.dontWordExport);
				self.usePromptBuilder(settings.usePromptBuilder === false ? false : true);
				self.showPageSize(settings.showPageSize);
				self.showImportExport(settings.showImportExport);
				self.canCopyReport(settings.canCopyReport);
				self.licenseType(settings.licenseType || settings.license || '');
				self.isEnterprise(self.licenseType() && self.licenseType().toLowerCase() === 'enterprise');
				if (self.isEnterprise()) {
					self.useFunctions(settings.useFunctions === true);
				} else {
					self.useFunctions(false);
				}
				self.functionsEnabled(self.useFunctions());
				self.showScheduling(settings.showScheduling);
				self.showDesignerHints(settings.showDesignerHints !== false);
				self.defaultDateFormat(settings.defaultDateFormat || 'United States');
				self.aiProvider(settings.aiProvider || '');
				self.aiApiKey(settings.aiApiKey || '');
				self.aiApiKeyChanged = false;
				self.aiModel(settings.aiModel || '');
				self.aiEnabled(settings.aiEnabled === true || (settings.aiProvider && settings.aiProvider !== ''));
				self.userSource(settings.userSource || 'code');
				self.loginMode(settings.loginMode || 'embedded');
				self.clientIdLabel(settings.clientIdLabel || 'Client Id');
				self.clientIds(_.isArray(settings.clientIds) ? settings.clientIds : []);
				//// Optionally, you can manually trigger change event for select elements
				$('#themeSelect').trigger('change');
				$('#timezoneSelect').trigger('change');
			} else {
				toastr.error('Connection Error');
				return false;
			}
		});
	};
	// Email settings stay on this server in appsettings.dotnetreport.json. The password and SendGrid key come
	// back masked and are only replaced when a new value is typed.
	self.loadEmailSettings = function () {
		return ajaxcall({ url: options.getEmailSettingsUrl }).done(function (settings) {
			settings = settings || {};
			self.emailServer(settings.emailServer || '');
			self.emailPort(settings.emailPort || '');
			self.emailUsername(settings.emailUserName || '');
			self.emailPassword(settings.emailPassword || '');
			self.emailName(settings.emailName || '');
			self.emailAddress(settings.emailAddress || '');
			self.emailProvider(settings.emailProvider || 'smtp');
			self.emailEnableSsl(settings.emailEnableSsl === true);
			self.sendGridApiKey(settings.sendGridApiKey || '');
		});
	};
	self.loadEmailSettings();

	self.saveEmailSettings = function () {
		var useSendGrid = self.emailProvider() === 'sendgrid';
		if (!(self.emailAddress() || '').trim()) { toastr.warning('Please enter the From email address'); return; }
		if (!useSendGrid && !(self.emailServer() || '').trim()) { toastr.warning('Please enter the SMTP server'); return; }
		if (useSendGrid && !(self.sendGridApiKey() || '').trim()) { toastr.warning('Please enter the SendGrid API key'); return; }

		return ajaxcall({
			url: options.saveEmailSettingsUrl,
			type: 'POST',
			data: JSON.stringify({
				emailProvider: self.emailProvider(),
				emailAddress: (self.emailAddress() || '').trim(),
				emailName: self.emailName() || '',
				emailServer: (self.emailServer() || '').trim(),
				emailPort: (self.emailPort() || '').toString().trim(),
				emailUserName: self.emailUsername() || '',
				emailPassword: self.emailPassword() || '',
				emailEnableSsl: self.emailEnableSsl(),
				sendGridApiKey: self.sendGridApiKey() || ''
			})
		}).done(function (response) {
			if (response && response.success !== false) {
				toastr.success('Email settings saved');
			} else {
				toastr.error((response && response.message) || 'Error saving the email settings');
			}
		});
	};
	// Subscription, read only
	self.subscription = ko.observable(null);
	self.subscriptionError = ko.observable('');
	self.loadSubscription = function () {
		if (self.subscription()) return;
		self.subscriptionError('');
		return ajaxcall({
			url: options.apiUrl,
			type: 'POST',
			data: JSON.stringify({ method: '/ReportApi/GetAccountInfo', model: JSON.stringify({ account: apiKey, dataConnect: dbKey }) })
		}).done(function (r) {
			if (r && r.d) r = r.d;
			r = r || {};
			var expires = r.ExpiresOn ? new Date(r.ExpiresOn + 'T00:00:00') : (r.Expires ? new Date(r.Expires) : null);
			var daysLeft = expires && !isNaN(expires) ? Math.ceil((expires - new Date()) / 86400000) : null;
			self.subscription({
				plan: r.Plan || '-',
				isTrial: r.IsTrial === true,
				expires: expires && !isNaN(expires) ? expires.toLocaleDateString() : (r.Expires || '-'),
				purchased: r.PurchasedOn ? new Date(r.PurchasedOn + 'T00:00:00').toLocaleDateString() : '',
				daysLeft: daysLeft,
				expired: daysLeft !== null && daysLeft < 0,
				expiringSoon: daysLeft !== null && daysLeft >= 0 && daysLeft <= 30,
				businessName: r.BusinessName || '',
				primaryContact: r.PrimaryContact || '',
				primaryEmail: r.PrimaryEmail || ''
			});
		}).fail(function () { self.subscriptionError('Could not load the subscription details'); });
	};

	self.openTestEmail = function () {
		$('#test-email-modal').modal('show');
	};
	self.sendTestEmail = function () {
		var to = (self.testEmailTo() || '').trim();
		if (!to) { toastr.warning('Please enter an email address to send the test to'); return; }
		return ajaxcall({
			url: options.sendTestEmailUrl,
			type: 'POST',
			data: JSON.stringify({ email: to })
		}).done(function (response) {
			if (response && response.success) {
				toastr.success('Test email sent to ' + to);
				$('#test-email-modal').modal('hide');
			}
			else toastr.error((response && response.message) || 'Could not send the test email');
		});
	};

	self.isValidforAppSetting = function () {
		var valid = validator.validateForm('#appSettingsForm');
		return valid;
	};
	self.getAppSettings();
}
ko.bindingHandlers.functionCode = {
	init: function (element, valueAccessor) {
		var code = valueAccessor();
		if (!window.CodeMirror) {
			ko.applyBindingsToNode(element, { textInput: code });
			return;
		}
		element.value = code() || '';
		var editor = CodeMirror.fromTextArea(element, {
			lineNumbers: true,
			mode: 'text/x-csharp',
			theme: 'default',
			matchBrackets: true,
			autoCloseBrackets: true
		});
		editor.on('change', function () { code(editor.getValue()); });
		setTimeout(function () { editor.refresh(); }, 0);
	}
};

var customFunctionManageModel = function (options, keys) {
	var self = this;
	self.keys = keys;
	self.functions = ko.observableArray(_.map(options.model.Functions, function (x) { return new customFunctionModel(x); }));
	self.search = ko.observable('');
	self.filtered = ko.pureComputed(function () {
		var search = _.trim(self.search()).toLowerCase();
		return _.filter(self.functions(), function (f) { return !search || (f.name() + ' ' + f.description()).toLowerCase().indexOf(search) >= 0; });
	});
	addListPaging(self);

	self.selectedFunction = ko.observable();
	self.showErrors = ko.observable(false);
	var saved = ko.observable('');

	function snapshot(f) {
		return {
			Id: f.id(),
			Name: f.name(),
			Namespace: f.namespace(),
			Description: f.description(),
			FunctionType: f.functionType() || 'csharp',
			ResultDataType: f.resultDataType(),
			Code: (f.code() || '').replace(/\r\n?/g, '\n'),
			Parameters: _.map(f.parameters(), function (p) {
				return { ParameterName: p.parameterName(), DisplayName: p.displayName(), Description: p.description(), DataType: p.datatype(), Required: p.required() !== false };
			})
		};
	}
	function open(f) {
		self.selectedFunction(new customFunctionModel(snapshot(f)));
		saved(JSON.stringify(snapshot(self.selectedFunction())));
		self.showErrors(false);
	}
	self.isDirty = ko.pureComputed(function () { return !!self.selectedFunction() && JSON.stringify(snapshot(self.selectedFunction())) !== saved(); });
	self.nameMissing = ko.pureComputed(function () { return self.showErrors() && !!self.selectedFunction() && !_.trim(self.selectedFunction().name()); });
	function ifClean(next) {
		if (!self.isDirty()) return next();
		bootbox.confirm('Discard the changes to this Custom Function?', function (ok) { if (ok) next(); });
	}
	self.typeText = function (f) { return f.functionType() === 'javascript' ? 'JavaScript' : 'C#'; };

	self.selectFunction = function (f) {
		if (self.selectedFunction() && self.selectedFunction().id() === f.id()) return;
		ifClean(function () { open(f); });
	};
	self.createNewFunction = function () {
		ifClean(function () {
			open(new customFunctionModel());
			setTimeout(function () { $('#function-name').editable('show'); }, 0);
		});
	};
	self.cancelEdit = function () { ifClean(function () { self.selectedFunction(null); }); };
	self.test = ko.observable(null);
	var testValues = {};
	self.openTest = function () {
		self.showErrors(true);
		if (!validate()) return;
		var f = self.selectedFunction();
		self.test({
			name: f.name(),
			parameters: _.map(f.parameters(), function (p) {
				return { name: p.parameterName(), description: p.description(), value: ko.observable(testValues[p.parameterName()] || '') };
			}),
			result: ko.observable(null)
		});
		$('#function-test-modal').modal('show');
	};
	self.runTest = function () {
		var t = self.test();
		_.forEach(t.parameters, function (p) { testValues[p.name] = p.value(); });
		t.result(null);
		return ajaxcall({
			url: options.testCustomFunctionUrl,
			type: 'POST',
			data: JSON.stringify({
				Function: snapshot(self.selectedFunction()),
				Values: _.map(t.parameters, function (p) { return p.value(); })
			})
		}).done(function (r) {
			r = r || {};
			t.result({ error: r.success ? '' : r.errorMessage || r.Message || 'The function returned an error.', value: r.result == null ? '(null)' : r.result === '' ? '(blank)' : r.result, type: r.type || '' });
		});
	};
	self.parameterMoved = function () { self.selectedFunction().parameters.valueHasMutated(); };

	function validate() {
		var f = self.selectedFunction();
		var valid = true;
		self.showErrors(true);
		f.name(_.trim(f.name()));

		if (!f.name()) {
			toastr.error("Function name is required");
			valid = false;
		}
		else if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(f.name())) {
			toastr.error("Function name must start with a letter and can only contain letters, numbers and underscores");
			valid = false;
		}
		else if (_.some(self.functions(), function (x) { return x.id() !== f.id() && x.name() === f.name(); })) {
			toastr.error("Function name is already in use");
			valid = false;
		}
		// Validate parameters
		var parameterErrors = []; var i = 1;
		self.selectedFunction().parameters().forEach(function (param) {
			var errors = param.validate();
			param.OrderBy = i++;
			param.required(param.required() === false ? false : true);
			if (errors.length > 0) {
				parameterErrors = parameterErrors.concat(errors);
			}
		});

		if (parameterErrors.length > 0) {
			// Handle the parameter errors, e.g., display them using toastr
			parameterErrors.forEach(function (error) {
				toastr.error(error);
			});
			valid = false;
		}

		return valid;
	}

	function post(url, data) { return ajaxcall({ url: url, type: 'POST', data: JSON.stringify(data) }); }
	function check(change) {
		return post(options.checkCustomFunctionUrl, change).then(function (r) {
			if (r && r.success) return r;
			var errors = (r || {}).compileErrors || [];
			if (!errors.length) toastr.error(_.escape((r || {}).errorMessage || 'Could not check this Custom Function'));
			return $.Deferred().reject(errors).promise();
		});
	}
	function usage(id) {
		return post(options.apiUrl, {
			method: '/ReportApi/GetCustomFunctionUsage',
			model: JSON.stringify({ account: self.keys.AccountApiKey, dataConnect: self.keys.DatabaseApiKey, funcId: id })
		}).then(function (r) {
			if (r && r.d) r = r.d;
			if (r && r.reports) return r.reports;
			toastr.error(_.escape((r || {}).Message || 'Could not check which reports use this Custom Function'));
			return $.Deferred().reject().promise();
		});
	}
	function movedArgument(before, f) {
		if (!before) return -1;
		var old = _.map(before.parameters(), function (p) { return p.parameterName(); });
		var now = _.map(f.parameters(), function (p) { return p.parameterName(); });
		return _.findIndex(old, function (name, i) {
			return name !== now[i] && (i >= now.length || _.includes(now, name) || _.includes(old, now[i]));
		});
	}

	self.saveFunction = function () {
		if (!validate()) return;
		var f = self.selectedFunction();
		var moved = movedArgument(_.find(self.functions(), function (x) { return x.id() === f.id(); }), f);

		return check({ Function: snapshot(f) }).then(function (checked) {
			if (moved < 0) return submit(f, checked.renamed);
			return usage(f.id()).then(function (reports) {
				var affected = _.map(_.filter(reports, function (r) { return r.arguments > moved; }), 'name');
				if (!affected.length) return submit(f, checked.renamed);
				reportUsage.confirm({
					title: 'Save Custom Function',
					message: '<p>The arguments were reordered or removed, and this Custom Function is used in ' + reportUsage.count(affected) + '. ' + (affected.length === 1 ? 'It' : 'They') + ' may show incorrect values or errors until the function field is updated. Are you sure you would like to continue?</p>' + reportUsage.list(affected),
					label: 'Save',
					className: 'btn-primary',
					confirm: function () { submit(f, checked.renamed); }
				});
			});
		}, function (errors) {
			if (_.isArray(errors) && errors.length) toastr.error('Custom Function not saved:<br>' + _.map(errors, _.escape).join('<br>'));
		});
	};

	function submit(f, renamed) {
		return post(options.apiUrl, {
			method: options.saveCustomFuncUrl,
			model: JSON.stringify({
				model: ko.mapping.toJS(f, { 'ignore': [] }),
				account: self.keys.AccountApiKey,
				dataConnect: self.keys.DatabaseApiKey
			})
		}).done(function (result) {
			if (!result || result.Message) {
				toastr.error(_.escape((result || {}).Message || 'Error saving Function'));
				return false;
			}

			var existing = _.find(self.functions(), function (x) { return x.id() === f.id(); });
			f.id(result);
			options.audit.saved('function', result, !existing);
			var item = new customFunctionModel(snapshot(f));
			if (existing) self.functions.replace(existing, item);
			else self.functions.push(item);
			_.forEach(renamed, function (r) {
				var match = _.find(self.functions(), function (x) { return x.id() === r.id; });
				if (match) match.code(r.code);
				options.audit.saved('function', r.id, false);
			});
			if (self.selectedFunction() === f) {
				if (_.some(renamed, { id: f.id() })) open(item);
				else saved(JSON.stringify(snapshot(f)));
			}

			toastr.success('Function saved successfully');

			self.buildCustomFunctions();
		});
	}

	self.buildCustomFunctions = function () {
		return ajaxcall({
			url: options.buildDynamicFunctionsUrl,
			type: 'POST'
		}).done(function (result) {
			if (!result) {
				toastr.error('Error building Functions: ' + result.Message);
				return false;
			}

			toastr.success('Functions built successfully');
		});
	}
	self.deleteFunction = function (functionModel) {
		var id = functionModel.id();
		var name = _.escape(functionModel.name());
		return check({ DeleteId: id }).then(function () {
			return usage(id).then(function (reports) {
				if (!reports.length) {
					bootbox.confirm("Are you sure you would like to delete the Custom Function '" + name + "'?", function (ok) { if (ok) submitDelete(id, name, false); });
					return;
				}
				reportUsage.confirm({
					title: 'Delete Custom Function',
					message: '<p>This Custom Function is used in ' + reportUsage.count(reports) + '. The columns using it will show an error until they are changed or removed. This cannot be undone. Are you sure you would like to delete it?</p>' + reportUsage.list(_.map(reports, 'name')),
					label: 'Delete',
					className: 'btn-danger',
					confirm: function () { submitDelete(id, name, true); }
				});
			});
		}, function (errors) {
			if (!_.isArray(errors) || !errors.length) return;
			bootbox.alert({
				title: 'Delete Custom Function',
				message: '<p>This Custom Function cannot be deleted because other functions use it. Please update them first.</p>' + reportUsage.list(errors)
			});
		});
	};
	function submitDelete(id, name, deleteIfInUse) {
		return post(options.apiUrl, {
			method: options.deleteCustomFuncUrl,
			model: JSON.stringify({
				account: self.keys.AccountApiKey,
				dataConnect: self.keys.DatabaseApiKey,
				funcId: id,
				deleteIfInUse: deleteIfInUse
			})
		}).done(function (result) {
			if (result && result.Message) { toastr.error(_.escape(result.Message)); return; }
			toastr.success("Deleted Function " + name);
			self.functions.remove(function (x) { return x.id() === id; });
			if (self.selectedFunction() && self.selectedFunction().id() === id) self.selectedFunction(null);
			self.buildCustomFunctions();
		});
	}
};

var customFunctionParameterModel = function (options, parentParameters) {
	var self = this;
	options = options || {};

	self.parameterName = ko.observable(options.ParameterName || '');
	self.displayName = ko.observable(options.DisplayName || '').extend({ required: true });
	self.description = ko.observable(options.Description || '');
	self.datatype = ko.observable(options.DataType || 'object');
	self.required = ko.observable(options.Required);
	self.isValid = ko.observable(true);
	self.errorMessage = ko.observable();

	self.validate = function () {
		var errors = [];

		// Required
		if (!self.parameterName().trim()) {
			errors.push("Argument name is required.");
		}

		// Format
		if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(self.parameterName())) {
			errors.push("Argument name must start with a letter and can only contain alphanumeric characters and underscores.");
		}

		// Unique
		var isUnique = parentParameters().every(function (param) {
			return param === self || param.parameterName() !== self.parameterName();
		});
		if (!isUnique) {
			errors.push("Argument name must be unique.");
		}

		self.isValid(errors.length === 0);
		self.errorMessage(errors.join(','));
		return errors;
	};
};

var customFunctionModel = function (options) {
	var self = this;
	options = options || {};
	self.id = ko.observable(options.Id || 0);
	self.name = ko.observable(options.Name || '');
	self.namespace = ko.observable(options.Namespace || '');
	self.description = ko.observable(options.Description || '');
	self.functionType = ko.observable(options.FunctionType || ''); // js or c#
	self.resultDataType = ko.observable(options.ResultDataType || '');
	self.code = ko.observable(options.Code || '');
	self.parameters = ko.observableArray([]);

	_.forEach(options.Parameters, function (x) {
		self.parameters.push(new customFunctionParameterModel(x, self.parameters));
	});

	self.addParameter = function () {
		var nextValueNumber = self.parameters().length + 1;
		var defaultParameterName = "param_" + nextValueNumber;
		self.parameters.push(new customFunctionParameterModel({
			ParameterName: defaultParameterName,
			DisplayName: "Parameter " + nextValueNumber
		}, self.parameters));
	};

	self.removeParameter = function (parameter) {
		bootbox.confirm("Are you sure you would like to remove this argument?", function (result) {
			if (result) {
				self.parameters.remove(parameter);
			}
		});
	};

}

$(function () {
	if (window.bootstrap && bootstrap.Tooltip) {
		new bootstrap.Tooltip(document.body, { selector: '[data-bs-toggle="tooltip"]', container: 'body', trigger: 'hover focus' });
	}
});

var drDirtyIgnore = ["saveTable", "JoinTable", "ForeignJoinTable", "isDirty", "savedState", "dataTable", "deleteTable", "availableColumns"];

function drRevertState(target, plain) {
	if (!target || !plain) return;
	Object.keys(plain).forEach(function (k) {
		if (drDirtyIgnore.indexOf(k) >= 0) return;
		var o = target[k];
		var v = plain[k];
		if (o === undefined || typeof o === 'function' && !ko.isObservable(o)) return;
		var cur = ko.unwrap(o);
		if (Array.isArray(v)) {
			if (!ko.isWriteableObservable(o)) return;
			if (v.length && v[0] && typeof v[0] === 'object') {
				var key = _.find(['ColumnName', 'ParameterName', 'Id'], function (n) { return v[0][n] !== undefined && v[0][n] !== null; });
				if (!key || !Array.isArray(cur)) return;
				var byKey = {};
				_.forEach(cur, function (item) { byKey[ko.unwrap(item[key])] = item; });
				var ordered = _.filter(_.map(v, function (p) { return byKey[p[key]]; }), Boolean);
				if (ordered.length !== cur.length) return;
				o(ordered);
				_.forEach(ordered, function (item, i) { drRevertState(item, v[i]); });
			} else {
				o(v.slice());
			}
		} else if (v !== null && typeof v === 'object') {
			if (cur && typeof cur === 'object') drRevertState(cur, v);
		} else if (ko.isWriteableObservable(o)) {
			if (cur !== v) o(v);
		}
	});
}
