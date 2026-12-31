/// .Net Report Builder helper methods

// Ajax call wrapper function
var activeBlockUICount = 0;

function ajaxcall(options) {
    var noBlocking = options.noBlocking === true;
    var useProgressBar = options.useProgressBar === true;
    var progressBarMessage = options.progressBarMessage || "Processing...";
    var progressBarId = 'ajaxProgressBarPopup';
    var progressInterval;

    if (useProgressBar && !document.getElementById(progressBarId)) {
        $('body').append(`
            <div id="${progressBarId}" class="progress-popup" style="position: fixed; top: 20px; right: 20px; z-index: 1050; width: 300px; display: none; background: #f8f9fa; border: 1px solid #dee2e6; border-radius: 8px; box-shadow: 0px 0px 10px rgba(0,0,0,0.1);">
                <div class="progress-popup-header" style="padding: 8px 12px; font-weight: bold; cursor: move; background: #007bff; color: #fff; border-top-left-radius: 8px; border-top-right-radius: 8px;">
                    <span>${progressBarMessage}</span>
                    <button type="button" class="close" style="background: none; border: none; color: #fff; float: right; font-size: 20px; line-height: 1;" onclick="$('#${progressBarId}').hide();">&times;</button>
                </div>
                <div class="progress" style="height: 10px; margin: 12px;">
                    <div class="progress-bar progress-bar-striped progress-bar-animated bg-success" role="progressbar" style="width: 0%;" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100"></div>
                </div>
            </div>
        `);

        $('#' + progressBarId).draggable({ handle: ".progress-popup-header" });
    }

    var $progressBarPopup = $('#' + progressBarId);
    var $progressBar = $progressBarPopup.find('.progress-bar');
    var currentProgress = 0;

    function showProgress() {
        $progressBarPopup.find('.progress-popup-header span').text(progressBarMessage);
        $progressBarPopup.show();
        currentProgress = 0;
        $progressBar.css('width', currentProgress + '%').attr('aria-valuenow', currentProgress);

        progressInterval = setInterval(function () {
            if (currentProgress < 90) {
                currentProgress += 10;
                $progressBar.css('width', currentProgress + '%').attr('aria-valuenow', currentProgress);
            }
        }, 500);
    }

    function completeProgress() {
        clearInterval(progressInterval);
        $progressBar.css('width', '100%').attr('aria-valuenow', 100);
        setTimeout(hideProgress, 500);
    }

    function hideProgress() {
        $progressBarPopup.hide();
    }

    options.hideProgress = hideProgress;

    if ($.blockUI && !noBlocking && !useProgressBar) {
        if (activeBlockUICount === 0) {
            $.blockUI({ baseZ: 500 });
        }
        activeBlockUICount++;
    }

    // setup your app auth here optionally
    var tokenKey = 'token-key';
    var token = JSON.parse(localStorage.getItem(tokenKey));
    var headers = new Headers();
    headers.append('Authorization', 'Bearer ' + token);

    var validationToken = $('input[name="__RequestVerificationToken"]').val();
    if (options.type == 'POST' && validationToken) {
        options.headers = options.headers || {};
        options.headers['RequestVerificationToken'] = validationToken;
    }

    var wasJson = false;
    if (typeof options.data === 'string') {
        wasJson = true;
        options.data = JSON.parse(options.data);
    }
    options.data = options.data || {};
    if (window.currentUserId) {
        options.data.userId = window.currentUserId;
    }
    if (wasJson) {
        options.data = JSON.stringify(options.data);
    }

    var beforeSend = function (x) {
        if (token && !options.url.startsWith("https://dotnetreport.com")) {
            x.setRequestHeader("Authorization", "Bearer " + token);
        }
        if (useProgressBar) showProgress();
    }
    var xhr = function () {
        var xhr = new window.XMLHttpRequest();
        if (useProgressBar) {
            xhr.upload.addEventListener("progress", function (evt) {
                if (evt.lengthComputable) {
                    var percentComplete = Math.min(90, Math.round((evt.loaded / evt.total) * 90));
                    $progressBar.css('width', percentComplete + '%').attr('aria-valuenow', percentComplete);
                }
            }, false);
            xhr.addEventListener("progress", function (evt) {
                if (evt.lengthComputable) {
                    var percentComplete = Math.min(90, Math.round((evt.loaded / evt.total) * 90));
                    $progressBar.css('width', percentComplete + '%').attr('aria-valuenow', percentComplete);
                }
            }, false);
        }
        return xhr;
    }

    var exportId = $("#exportId").val();
    if (exportId) {
        if (options.type && options.type.toUpperCase() === "POST") {
            options.data = options.data || {};
            if (typeof options.data === "string") {
                var obj = JSON.parse(options.data || "{}");
                obj.exportId = exportId;
                options.data = JSON.stringify(obj);
            } else {
                options.data.exportId = exportId;
            }
        } else {
            options.url += (options.url.indexOf("?") === -1 ? "?" : "&") + "exportId=" + encodeURIComponent(exportId);
        }
    }

    if (options.success) {
        options.beforeSend = beforeSend;
        options.xhr = xhr;

        return $.ajax(options);
    }

    return $.ajax({
        url: options.url,
        type: options.type || "GET",
        data: options.data,
        cache: options.cache || false,
        dataType: options.dataType || "json",
        contentType: options.contentType || "application/json; charset=utf-8",
        headers: options.headers || {},
        async: options.async === false ? options.async : true,
        xhr: xhr,
        beforeSend: beforeSend
    }).done(function (data) {
            if (useProgressBar) {
                completeProgress();
            }
            if ($.unblockUI && !noBlocking) {
                activeBlockUICount = Math.max(0, activeBlockUICount - 1);
                if (activeBlockUICount === 0) {
                    $.unblockUI();
                }
            }
            delete options;
        })
        .fail(function (jqxhr, status, error) {
            if (useProgressBar) {
                hideProgress();
            }
            if ($.unblockUI) {
                $.unblockUI();
            }
            delete options;
            handleAjaxError(jqxhr, status, error);
        });
}


function handleAjaxError(jqxhr, status, error) {
    if (jqxhr.responseJSON && jqxhr.responseJSON.d) jqxhr.responseJSON = jqxhr.responseJSON.d;
    if (jqxhr.responseJSON && jqxhr.responseJSON.Result && jqxhr.responseJSON.Result.Message) jqxhr.responseJSON = jqxhr.responseJSON.Result;
    var msg = jqxhr.responseJSON ? "\n" + (jqxhr.responseJSON.Message || jqxhr.responseJSON.message || jqxhr.responseJSON.errorMessage || "") : "";

    switch (error) {
        case "Conflict":
            toastr.error("Conflict detected. Please ensure the record is not a duplicate and that it has no related records." + msg);
            break;
        case "Bad Request":
            toastr.error("Validation failed for your request. Please make sure the data provided is correct." + msg);
            break;
        case "Unauthorized":
            toastr.error("You are not authorized to make that request." + msg);
            break;
        case "Forbidden":
            location.reload(true);
            break;
        case "Not Found":
            toastr.error("Record not found." + msg);
            break;
        case "Internal Server Error":
            toastr.error("The system was unable to complete your request. <br>Service Response: " + msg);
            break;
        case "Service Unavailable":
            toastr.error(msg, "", { preventDuplicates: true });
            break;
        default:
            toastr.error(status + ": " + msg);
    }
}

function downloadJson(content, fileName, contentType) {
    var jsonBlob = new Blob([content], { type: contentType });
    var url = URL.createObjectURL(jsonBlob);
    var a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
}
   // knockout binding extenders
ko.bindingHandlers.drSidePanel = {
    init: function (element, valueAccessor) {
        var opts = valueAccessor();
        if (!opts.inModal && $(element).closest('.modal').length) return;
        var open = ko.isObservable(opts) ? opts : opts.open;
        var anchor = document.createElement('span');
        anchor.style.display = 'none';
        element.parentNode.insertBefore(anchor, element);
        var backdrop = null, timer = null, disposed = false;
        var close = function () { open(false); };
        element.addEventListener('click', function (e) {
            var link = e.target.closest('[data-bs-toggle="tab"], [data-bs-toggle="pill"]');
            if (!link || !element.contains(link)) return;
            var target = link.getAttribute('data-bs-target') || link.getAttribute('href') || '';
            if (target.charAt(0) !== '#') return;
            var pane = element.querySelector('[id="' + target.slice(1) + '"]');
            if (!pane) return;
            e.preventDefault();
            e.stopPropagation();
            var nav = link.closest('.nav');
            if (nav) nav.querySelectorAll('.nav-link').forEach(function (l) { l.classList.remove('active'); l.setAttribute('aria-selected', 'false'); });
            link.classList.add('active');
            link.setAttribute('aria-selected', 'true');
            Array.prototype.forEach.call(pane.parentElement.children, function (p) { if (p.classList.contains('tab-pane')) p.classList.remove('active', 'show'); });
            pane.classList.add('active', 'show');
        }, true);
        var onKey = function (e) {
            if (opts.keepOpen) return;
            if (e.key === 'Escape' && !document.querySelector('.modal.show')) close();
        };
        var host = null;
        var onHostKey = function (e) {
            if (e.key !== 'Escape' || element.contains(e.target)) return;
            e.stopPropagation();
            if (!opts.keepOpen) close();
        };
        if (opts.inModal) element.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape' || !element.classList.contains('open')) return;
            e.stopPropagation();
            if (!opts.keepOpen) close();
        });
        var unlock = function () {
            if (document.querySelector('.dr-side-panel.open')) return;
            document.documentElement.classList.remove('dr-side-lock');
            document.body.classList.remove('dr-side-lock');
        };
        var show = function () {
            clearTimeout(timer);
            if (!backdrop) {
                backdrop = document.createElement('div');
                backdrop.className = 'dr-side-backdrop' + (opts.light ? ' dr-side-light' : '');
                if (!opts.keepOpen) backdrop.addEventListener('click', close);
            }
            host = (opts.inModal && $(anchor).closest('.modal')[0]) || document.body;
            host.appendChild(backdrop);
            host.appendChild(element);
            element.classList.add('dr-side-panel');
            if (opts.wide) element.classList.add('dr-side-wide');
            document.documentElement.classList.add('dr-side-lock');
            document.body.classList.add('dr-side-lock');
            document.addEventListener('keydown', onKey);
            void element.offsetWidth;
            element.classList.add('open');
            backdrop.classList.add('open');
            if (opts.inModal) {
                host.addEventListener('keydown', onHostKey, true);
                element.tabIndex = -1;
                setTimeout(function () { if (open() && !element.contains(document.activeElement)) element.focus({ preventScroll: true }); }, 50);
            }
        };
        var restore = function () {
            element.classList.remove('dr-side-panel', 'dr-side-wide', 'open');
            if (backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
            if (anchor.parentNode) anchor.parentNode.insertBefore(element, anchor.nextSibling);
            unlock();
        };
        var hide = function () {
            document.removeEventListener('keydown', onKey);
            if (host) host.removeEventListener('keydown', onHostKey, true);
            if (!element.classList.contains('dr-side-panel')) return;
            element.classList.remove('open');
            if (backdrop) backdrop.classList.remove('open');
            unlock();
            timer = setTimeout(function () { if (!open() && !disposed) restore(); }, 300);
        };
        var sub = open.subscribe(function (v) { v ? show() : hide(); });
        if (open()) show();
        ko.utils.domNodeDisposal.addDisposeCallback(anchor, function () {
            disposed = true;
            clearTimeout(timer);
            sub.dispose();
            document.removeEventListener('keydown', onKey);
            if (host) host.removeEventListener('keydown', onHostKey, true);
            if (backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
            if (element.parentNode && element.parentNode !== anchor.parentNode) ko.removeNode(element);
            open(false);
            unlock();
        });
    }
};

ko.bindingHandlers.stopBindings = {
    init: function () {
        return { controlsDescendantBindings: true };
    }
};

// KPI vertical alignment: stretches the KPI to the free height of its dashboard tile
ko.bindingHandlers.kpiVerticalAlign = {
    init: function (element) {
        var body = $(element).closest('.list-overflow-auto, .dash-preview-body')[0];
        if (!body || !window.ResizeObserver) return;
        element._kpiBody = body;
        var observer = new ResizeObserver(function () { ko.bindingHandlers.kpiVerticalAlign.fit(element); });
        observer.observe(body);
        // content above the KPI (filter summary, description) can change after it renders
        Array.prototype.forEach.call(body.children, function (child) { observer.observe(child); });
        ko.utils.domNodeDisposal.addDisposeCallback(element, function () { observer.disconnect(); });
    },
    update: function (element, valueAccessor) {
        element._kpiAlign = ko.unwrap(valueAccessor()) || 'top';
        ko.bindingHandlers.kpiVerticalAlign.fit(element);
    },
    fit: function (element) {
        var body = element._kpiBody, align = element._kpiAlign;
        element.style.minHeight = '';
        element.style.display = '';
        if (!body || !align || align === 'top') return;

        // the KPI gets whatever height the rest of the tile doesn't use
        var bodyTop = body.getBoundingClientRect().top + body.clientTop - body.scrollTop;
        var contentBottom = 0;
        Array.prototype.forEach.call(body.children, function (child) {
            contentBottom = Math.max(contentBottom, child.getBoundingClientRect().bottom + parseFloat(getComputedStyle(child).marginBottom || 0));
        });
        var used = contentBottom - bodyTop + parseFloat(getComputedStyle(body).paddingBottom || 0);
        var free = element.offsetHeight + body.clientHeight - used - 1;
        if (free <= element.offsetHeight) return;

        element.style.display = 'flex';
        element.style.flexDirection = 'column';
        element.style.justifyContent = align === 'middle' ? 'center' : 'flex-end';
        element.style.minHeight = free + 'px';

        // large fonts can spill past their box; take back whatever still overflows
        var over = body.scrollHeight - body.clientHeight;
        if (over > 0) element.style.minHeight = Math.max(free - over, 0) + 'px';
    }
};

ko.bindingHandlers.bsPopover = {
    init: function (element, valueAccessor) {
        var opts = valueAccessor() || {};
        opts.sanitize = false;
        var pop = new bootstrap.Popover(element, opts);
        ko.utils.domNodeDisposal.addDisposeCallback(element, function () {
            pop.dispose();
        });
    }
};

ko.bindingHandlers.datepicker = {
    init: function (element, valueAccessor, allBindingsAccessor) {
        //initialize datepicker with some optional options
        var options = allBindingsAccessor().datepickerOptions || {};
        if (!options.dateFormat && window._defaultDateFormat) {
            options.dateFormat = window._defaultDateFormat;
        }
        $(element).datepicker(options);

        //handle the field changing
        ko.utils.registerEventHandler(element, "change", function () {
           var observable = valueAccessor();
           var date = $(element).datepicker('getDate');
            if (date) {
                var value = options.value;
                if (value) value(date.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' }));
            }
        });

        ko.utils.domNodeDisposal.addDisposeCallback(element, function () {
            $(element).datepicker("destroy");
        });

    },
    //update the control when the view model changes
    update: function (element, valueAccessor) {
        var value = ko.utils.unwrapObservable(valueAccessor());
        if (value === null || value === undefined) {
            $(element).datepicker("setDate", null);
            $(element).val('');
        } else if (value && isNaN(new Date(value).getTime())) {
            $(element).val(value).addClass('is-invalid').attr('title', 'This is not a valid date, please pick a date');
            return;
        } else if (value) {
            $(element).removeClass('is-invalid').removeAttr('title');
            var fmt = $(element).datepicker("option", "dateFormat") || window._defaultDateFormat || 'mm/dd/yy';
            var formattedDate = $.datepicker.formatDate(fmt, new Date(value));
            if (formattedDate !== $(element).val()) {
                $(element).datepicker("setDate", formattedDate);
            }
        }
    }
};

ko.bindingHandlers.fadeVisible = {
    init: function (element, valueAccessor) {
        // Initially set the element to be instantly visible/hidden depending on the value
        var value = valueAccessor();
        $(element).toggle(ko.utils.unwrapObservable(value)); // Use "unwrapObservable" so we can handle values that may or may not be observable
    },
    update: function (element, valueAccessor) {
        // Whenever the value subsequently changes, slowly fade the element in or out
        var value = valueAccessor();
        ko.utils.unwrapObservable(value) ? $(element).fadeIn("slow") : $(element).hide();
    }
};

ko.bindingHandlers.checkedInArray = {
    init: function (element, valueAccessor) {
        ko.utils.registerEventHandler(element, "click", function () {
            var options = ko.utils.unwrapObservable(valueAccessor()),
                array = options.array, // don't unwrap array because we want to update the observable array itself
                value = ko.utils.unwrapObservable(options.value),
                checked = element.checked;
            if (value && value.dynamicTableId !== null && value.fieldId === 0) {
                var arraylist = ko.utils.unwrapObservable(array);
                var matchingItem = arraylist.find(item => item.fieldName === value.fieldName && item.dynamicTableId === value.dynamicTableId);
                value = matchingItem || value;
            }
            ko.utils.addOrRemoveItem(array, value, checked);
        });
    },
    update: function (element, valueAccessor) {
        var options = ko.utils.unwrapObservable(valueAccessor()),
            array = ko.utils.unwrapObservable(options.array),
            value = ko.utils.unwrapObservable(options.value);
            isChecked = ko.utils.arrayIndexOf(array, value) >= 0;
        if (value && value.dynamicTableId !== null && value.fieldId === 0) {
            var matchingItem = array.find(item => item.fieldName === value.fieldName && item.dynamicTableId === value.dynamicTableId);
            if (matchingItem) {
                isChecked = true;
            }
        }
        element.checked = isChecked;
    }
};

ko.bindingHandlers.hintText = {
    read: function (element) {
        var text = '';
        (function walk(parent) {
            _.forEach(parent.childNodes, function (node) {
                if (node.nodeType === 3) text += node.nodeValue;
                else if (node.nodeName === 'BR') { if (node.nextSibling || parent === element) text += '\n'; }
                else if (node.nodeType === 1) {
                    if (/^(DIV|P|LI|PRE)$/.test(node.nodeName) && node.previousSibling) text += '\n';
                    walk(node);
                }
            });
        })(element);
        return text.replace(/\u00a0/g, ' ').trim();
    },
    init: function (element, valueAccessor) {
        var changed = function () { valueAccessor()(ko.bindingHandlers.hintText.read(element)); };
        $(element).on('input blur', changed);
        $(element).on('blur', function () { if (!ko.bindingHandlers.hintText.read(element)) element.innerHTML = ''; });
        element.addEventListener('tribute-replaced', changed);
    },
    update: function (element, valueAccessor) {
        var value = ko.unwrap(valueAccessor()) || '';
        if (ko.bindingHandlers.hintText.read(element) !== value.trim()) $(element).text(value);
    }
};

function withDropdownParent(element, options) {
    var modal = $(element).closest('.modal');
    if (modal.length) options.dropdownParent = modal;
    else if (!$(options.dropdownParent).length) options.dropdownParent = $(document.body);
    return options;
}

ko.bindingHandlers.select2 = {
    after: ["options", "value"],
    init: function (el, valueAccessor, allBindingsAccessor, viewModel) {
        var allBindings = allBindingsAccessor();
        var s2opts = $.extend(
            {
                width: '100%',
                dropdownAutoWidth: true,
                dropdownParent: $(el).closest('.modal').length ? $(el).closest('.modal') : $(document.body),
                templateResult: function (item) {
                    if (!item.text) return item.text;
                    return $('<span style="white-space: pre-wrap; overflow-wrap: anywhere;">' + item.text + '</span>');
                },
                templateSelection: function (item) {
                    if (!item.text) return item.text;
                    return $('<span style="white-space: pre;">' + item.text + '</span>');
                },
                escapeMarkup: function (markup) {
                    return markup; // IMPORTANT
                }

            },
            ko.unwrap(valueAccessor()) || {}
        );
        
        if (s2opts.plainText) {
            s2opts.templateResult = s2opts.templateSelection = function (item) { return $('<span></span>').text(item.text || ''); };
            delete s2opts.plainText;
        }
        $(el).select2(withDropdownParent(el, s2opts));

        var lookupSearch = allBindings.lookupSearch;
        if (typeof lookupSearch === 'function') {
            var searchTimer;
            $(el).on('select2:open.lookupsearch', function () {
                var $search = $('.select2-container--open .select2-search__field');
                $search.off('input.lookupsearch').on('input.lookupsearch', function () {
                    var term = this.value;
                    clearTimeout(searchTimer);
                    searchTimer = setTimeout(function () {
                        var p = lookupSearch(term);
                        if (p && p.done) p.done(function () { $(el).trigger('change.select2'); });
                    }, 350);
                });
            });
        }
        // Sync user selection back to KO value observable (Select2 v4)
        $(el).on('change.select2binding', function () {
            if (allBindings.value && ko.isObservable(allBindings.value)) {
                var raw = $(el).val();
                allBindings.value(raw ? (isNaN(raw) ? raw : parseInt(raw, 10)) : null);
            }
        });
        ko.utils.domNodeDisposal.addDisposeCallback(el, function () {
            $(el).off('change.select2binding');
            $(el).off('select2:open.lookupsearch');
            if (el && $(el).length && $(el).data('select2')) {
                $(el).select2('destroy');
            }
        });
    },
    update: function (el, valueAccessor, allBindingsAccessor, viewModel) {
        var allBindings = allBindingsAccessor();
        if (!$(el).data('select2')) return;
        if (allBindings.selectedOptions && ko.isObservable(allBindings.selectedOptions)) {
            var selectedVals = ko.unwrap(allBindings.selectedOptions) || [];
            $(el).val(selectedVals).trigger('change.select2');

        } else if ("value" in allBindings) {
            var newValue = ko.unwrap(allBindings.value);
            $(el).val(newValue != null ? newValue : null).trigger('change.select2');
        }
    }
};

ko.bindingHandlers.select2Value = {
    init: function (element, valueAccessor, allBindingsAccessor) {
        var allBindings = allBindingsAccessor();
        var value = ko.unwrap(valueAccessor());

        // Initialize select2
        var s2ValOpts = allBindings.select2Value || {};
        $(element).select2(withDropdownParent(element, s2ValOpts));

        // When an item is selected, update the observable with the full item object
        $(element).on('select2:select', function (e) {
            var selectedItem = e.params.data;
            //valueAccessor()(selectedItem); // Update the observable with the full object
        });

        // Handle clearing the selection
        $(element).on('select2:unselect', function () {
            valueAccessor()(null);
        });
    },
    update: function (element, valueAccessor) {
        var value = ko.unwrap(valueAccessor());
        if (value && value.id != null) $(element).val(value.id).trigger('change'); else $(element).trigger('change.select2');
    }
};

ko.bindingHandlers.select2Text = {
    init: function (element, valueAccessor, allBindings, viewModel, bindingContext) {
        var options = allBindings.get('select2') || {};
        var idObservable = allBindings.get('select2TableId');
        $(element).select2(withDropdownParent(element, options));

        $(element).on('select2:select', function (event) {
            var selectedText = event.params.data.text;
            var value = valueAccessor();
            value(selectedText);  // Set the observable to the selected text instead of the id
            if (ko.isObservable(idObservable)) {
                idObservable(event.params.data.tableId); // adjust based on object
            }
        });
    },
    update: function (element, valueAccessor, allBindings) {
        var value = ko.unwrap(valueAccessor());
        $(element).val(value).trigger('change');
    }
};
ko.bindingHandlers.notifyChange = {
    init: function (element, valueAccessor, allBindings, viewModel, bindingContext) {
        const callback = valueAccessor(); // function to call
        element.addEventListener('change', function () {
            callback(element.value); // Pass selected value
        });
    }
};

ko.bindingHandlers.highlightedText = {
    update: function (element, valueAccessor) {
        var options = valueAccessor();
        var value = ko.utils.unwrapObservable(options.text) || '';
        var search = ko.utils.unwrapObservable(options.highlight) || '';
        var css = ko.utils.unwrapObservable(options.css) || 'highlight';

        // Escape special characters in the search term
        var escapedSearch = search.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');

        element.textContent = '';
        if (!search) { element.textContent = value; return; }
        String(value).split(new RegExp('(' + escapedSearch + ')', 'gi')).forEach(function (part, i) {
            if (!part) return;
            var node = document.createTextNode(part);
            if (i % 2) {
                var mark = document.createElement('span');
                mark.className = css;
                mark.appendChild(node);
                node = mark;
            }
            element.appendChild(node);
        });
    }
};

ko.bindingHandlers.tableSortable = {
    init: function (element, valueAccessor) {
        const options = valueAccessor();

        $(element).sortable({
            cursor: "move",
            placeholder: options.placeholder || "sortable-placeholder",
            handle: options.handle || null,
            helper: function (e, tr) {
                const $originals = tr.children();
                const $helper = tr.clone();
                $helper.children().each(function (index) {
                    $(this).width($originals.eq(index).width());
                });
                return $helper;
            },
            update: function (e, ui) {
                const item = ko.dataFor(ui.item[0]);
                const array = ko.unwrap(options.data);

                const oldIndex = ui.item.data("oldIndex");
                const newIndex = ui.item.index();

                if (oldIndex !== newIndex) {
                    array.splice(oldIndex, 1);
                    array.splice(newIndex, 0, item);
                    if (typeof options.afterMove === "function") {
                        options.afterMove({ item, oldIndex, newIndex });
                    }
                }
            },
            start: function (e, ui) {
                ui.item.data("oldIndex", ui.item.index());
            }
        });
    }
};

ko.bindingHandlers.sortableColumns = {
    init: function (element, valueAccessor, allBindingsAccessor, viewModel, bindingContext) {
        var options = valueAccessor() || {};
        var selectedFields = options.selectedFields;
        $(element).sortable({
            items: "> th",
            handle: options.handle || ".sortable",
            axis: options.axis || "x", // Restrict to horizontal movement
            cursor: options.cursor || "move",
            placeholder: options.placeholder || "drop-highlight",
            stop: function (event, ui) {
                var newOrder = $(element).sortable("toArray");
                var itemId = ui.item.attr('id');
                var isPivotColumn = itemId.includes('pivot--');
                if (isPivotColumn) {
                    var pivotColumnOrder = newOrder.filter(function (item) {
                        return item.includes('pivot--');
                    });
                    if (pivotColumnOrder.length > 0) {
                        var pivotColumnOrderWithoutPrefix = pivotColumnOrder.map(function (item) {
                            return '[' + item.replace('pivot--', '') + ']';
                        });
                        var pivotColumnOrderString = pivotColumnOrderWithoutPrefix.join(',');
                        bindingContext.$parents[2].PivotColumns(pivotColumnOrderString);
                    }
                }
                else if (ko.isObservable(selectedFields)) {
                    var sortedFields = selectedFields().slice().sort(function (a, b) {
                        var indexA = newOrder.indexOf(a.fieldId.toString());
                        var indexB = newOrder.indexOf(b.fieldId.toString());
                        return indexA - indexB;
                    });
                    selectedFields(sortedFields);
                }
                bindingContext.$parents[2].sortReportHeaderColumn();
            }
        }).disableSelection(); // Prevent text selection while dragging
    }
};

ko.bindingHandlers.moveToInlineContainer = {
    init: function (element, valueAccessor, allBindings, viewModel, bindingContext) {
        var data = ko.unwrap(valueAccessor());
        if (data && data._isInline) {
            var tryMove = function (attempts) {
                // Scope search to the sibling renderedHtml div within the same row
                // DOM structure: foreach:Rows > [div html:renderedHtml] [div foreach:subReportsRan > element]
                var searchScope = null;
                var subReportsDiv = element.parentElement; // foreach:subReportsRan div
                if (subReportsDiv) {
                    searchScope = subReportsDiv.previousElementSibling; // html:renderedHtml div
                }
                if (!searchScope) {
                    searchScope = document; // fallback
                }
                var selector = '.subreport-inline-container[data-subreport-report-id="' + data._inlineReportId + '"][data-subreport-field-id="' + data._inlineFieldId + '"]';
                var rowSelector = selector + '[data-subreport-row="' + (data._inlineRowIndex || 0) + '"]';
                var container = searchScope.querySelector(rowSelector) || searchScope.querySelector(selector);
                var rowsScope = subReportsDiv ? subReportsDiv.closest('.dr-render-rows') : null;
                if (!container && rowsScope) {
                    container = _.find(rowsScope.querySelectorAll(rowSelector), function (c) { return c.closest('.dr-render-rows') === rowsScope; }) || null;
                }
                if (container) {
                    // Clear previous binding if placeholder was replaced
                    if (container._bound) {
                        ko.cleanNode(container);
                        container.innerHTML = '';
                    }
                    container._bound = true;
                    container._boundData = data;
                    var wrapper = document.createElement('div');
                    container.appendChild(wrapper);
                    ko.applyBindingsToNode(wrapper, { template: { name: 'subreport-content', data: data } }, bindingContext);
                } else if (attempts > 0) {
                    setTimeout(function () { tryMove(attempts - 1); }, 200);
                }
            };
            setTimeout(function () { tryMove(20); }, 100);
        }
    }
};

function stripPositionRelativeDeclaration(style) {
    if (!style) return style;
    return style
        .replace(/(?:^|;)\s*position\s*:\s*relative\s*(?=;|$)/i, '')
        .replace(/^\s*;+\s*/, '')
        .replace(/;\s*$/, '')
        .trim();
}

function stripTableResizeArtifacts(html) {
    if (!html) return html;
    var wrapper = document.createElement('div');
    wrapper.innerHTML = html;

    wrapper.querySelectorAll('.resize-col, .resize-row, .resize-corner').forEach(function (handle) {
        if (handle.parentNode) handle.parentNode.removeChild(handle);
    });

    wrapper.querySelectorAll('.dnr-resize-anchor').forEach(function (el) {
        el.classList.remove('dnr-resize-anchor');
        if (!el.getAttribute('class')) el.removeAttribute('class');
    });

    wrapper.querySelectorAll('table[style], th[style], td[style]').forEach(function (el) {
        var raw = el.getAttribute('style');
        var stripped = stripPositionRelativeDeclaration(raw);
        if (stripped !== raw) {
            if (stripped) el.setAttribute('style', stripped);
            else el.removeAttribute('style');
        }
    });

    return wrapper.innerHTML;
}

var _dnrUnsafeElements = { SCRIPT: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, APPLET: 1, LINK: 1, META: 1, BASE: 1, FRAME: 1, FRAMESET: 1 };
var _dnrUriAttributes = ['href', 'src', 'xlink:href', 'action', 'formaction', 'data'];

function sanitizeReportHtml(html) {
    if (html == null || typeof html !== 'string' || html.indexOf('<') < 0) return html;

    var doc;
    try {
        doc = new DOMParser().parseFromString(html, 'text/html');
    } catch (e) {
        return '';
    }

    var all = doc.body.querySelectorAll('*');
    for (var i = all.length - 1; i >= 0; i--) {
        var el = all[i];
        if (_dnrUnsafeElements[el.tagName]) {
            if (el.parentNode) el.parentNode.removeChild(el);
            continue;
        }
        for (var j = el.attributes.length - 1; j >= 0; j--) {
            var attr = el.attributes[j];
            var name = attr.name.toLowerCase();
            if (name.indexOf('on') === 0 || name === 'srcdoc') {
                el.removeAttribute(attr.name);
            } else if (_dnrUriAttributes.indexOf(name) >= 0) {
                // strip whitespace/control chars that can disguise the scheme (e.g. "java\nscript:")
                var val = (attr.value || '').replace(/[\u0000-\u0020]/g, '').toLowerCase();
                if (val.indexOf('javascript:') === 0 || val.indexOf('vbscript:') === 0 ||
                    (val.indexOf('data:') === 0 && val.indexOf('data:image/') !== 0)) {
                    el.removeAttribute(attr.name);
                }
            }
        }
    }
    return doc.body.innerHTML;
}

function secureSummernoteCodeview($el) {
    if (!$el || !$el.length || $el.data('dnrCodeviewSecured')) return;
    $el.data('dnrCodeviewSecured', true);

    try {
        var context = $el.data('summernote');
        var codeview = context && context.modules && context.modules.codeview;
        if (codeview) {
            var origPurify = codeview.purify ? codeview.purify.bind(codeview) : null;
            codeview.purify = function (value) {
                return sanitizeReportHtml(origPurify ? origPurify(value) : value);
            };
        }
    } catch (e) { /* render-side sanitizer remains the safety net */ }

    $el.on('summernote.codeview.toggled', function () {
        var $editor = $el.next('.note-editor');
        if (!$editor.hasClass('codeview')) {
            var code = $el.summernote('code');
            var clean = sanitizeReportHtml(code);
            if (clean !== code) $el.summernote('code', clean);
        }
    });
}

(function () {
    if (!$.fn || typeof $.fn.summernote !== 'function' || $.fn.summernote.__dnrSecured) return;
    var origSummernote = $.fn.summernote;

    function enterInsertsLineBreak(e) {
        if (e.shiftKey || e.ctrlKey || e.metaKey) return;

        var sel = window.getSelection();
        if (sel && sel.rangeCount) {
            var node = sel.getRangeAt(0).startContainer;
            if (node.nodeType === 3) node = node.parentNode;
            if ($(node).closest('li').length) return;
        }

        e.preventDefault();
        var inserted = false;
        try { inserted = document.execCommand('insertLineBreak'); } catch (err) { inserted = false; }
        if (!inserted) $(this).summernote('pasteHTML', '<br>');
    }

    var wrapped = function () {
        var args = Array.prototype.slice.call(arguments);
        if (args.length >= 2 && (args[0] === 'code' || args[0] === 'pasteHTML') && typeof args[1] === 'string') {
            args[1] = sanitizeReportHtml(args[1]);
        }
        var isInit = args.length === 0 || $.isPlainObject(args[0]);

        if (isInit) {
            args[0] = $.extend({}, args[0]);
            args[0].callbacks = $.extend({}, args[0].callbacks);
            if (!args[0].callbacks.onEnter) args[0].callbacks.onEnter = enterInsertsLineBreak;
        }
        var result = origSummernote.apply(this, args);
        if (isInit) {
            this.each(function () { secureSummernoteCodeview($(this)); });
        }
        return result;
    };

    // Preserve any statics Summernote hung off the plugin function.
    for (var k in origSummernote) {
        if (Object.prototype.hasOwnProperty.call(origSummernote, k)) wrapped[k] = origSummernote[k];
    }
    wrapped.__dnrSecured = true;
    $.fn.summernote = wrapped;
})();

ko.bindingHandlers.summernote = {
    init: function (element, valueAccessor, allBindings) {
        const observable = valueAccessor();

        const options = {
            height: 300,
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
            dialogsInBody: false,
            tableresize: true,
            callbacks: {
                onBlur: function () {
                    if (ko.isObservable(observable)) {
                        observable($(element).summernote('code'));
                    }
                }
            }
        };

        $(element).summernote(options);

        var _codeViewActive = false;
        $(element).on('summernote.codeview.toggled', function () {
            _codeViewActive = !_codeViewActive;
            if (_codeViewActive) {
                var $codable = $(element).next('.note-editor').find('.note-codable');
                var html = $codable.val();
                var cleaned = stripTableResizeArtifacts(html);
                if (cleaned !== html) {
                    $codable.val(cleaned);
                }
            }
        });

        const value = ko.unwrap(observable);
        $(element).summernote('code', value || "");

        if (ko.isObservable(observable)) {
            observable.editor = $(element);
        }

        ko.utils.domNodeDisposal.addDisposeCallback(element, function () {
            $(element).summernote('destroy');
        });
    },
    update: function (element, valueAccessor) {
        const value = ko.unwrap(valueAccessor());
        if ($(element).summernote('code') !== value) {
            $(element).summernote('code', value || "");
        }
    }
};

function redirectToReport(url, prm, newtab, multipart) {
    prm = (typeof prm == 'undefined') ? {} : prm;
    newtab = (typeof newtab == 'undefined') ? false : newtab;
    multipart = (typeof multipart == 'undefined') ? true : multipart;
    var form = document.createElement("form");
    $(form).attr("id", "reg-form").attr("name", "reg-form").attr("action", url).attr("method", "post");
    if (multipart) {
        $(form).attr("enctype", "multipart/form-data");
    }
    if (newtab) {
        $(form).attr("target", "_blank");
    }
    $.each(prm, function (key) {
        $(form).append('<input type="text" name="' + key + '" value="' + escape(this) + '" />');
    });
    document.body.appendChild(form);
    form.submit();
    document.body.removeChild(form);

    return false;
}

function htmlDecode(input) {
    var e = document.createElement('div');
    e.innerHTML = input;
    return e.childNodes.length === 0 ? "" : e.childNodes[0].nodeValue;
}

// Bootbox renders the message and title as html and is no longer maintained, so every dialog is
// sanitized here instead of at each call site. Formatting tags are kept, scripts and events are not.
(function () {
    if (typeof bootbox === 'undefined' || !bootbox.dialog) return;

    var allowedTags = ['A', 'B', 'BR', 'CODE', 'DIV', 'EM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR', 'I', 'LI',
        'OL', 'P', 'PRE', 'SMALL', 'SPAN', 'STRONG', 'TABLE', 'TBODY', 'TD', 'TH', 'THEAD', 'TR', 'U', 'UL'];
    var allowedAttributes = ['class', 'style', 'title', 'colspan', 'rowspan', 'href', 'target'];
    var dropContentTags = ['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'FORM', 'INPUT'];

    function clean(node) {
        var children = Array.prototype.slice.call(node.children);
        for (var i = 0; i < children.length; i++) {
            var child = children[i];
            if (dropContentTags.indexOf(child.tagName) > -1) {
                child.parentNode.removeChild(child);
                continue;
            }
            if (allowedTags.indexOf(child.tagName) === -1) {
                // keep the text, drop the tag
                child.parentNode.replaceChild(document.createTextNode(child.textContent || ''), child);
                continue;
            }
            var attributes = Array.prototype.slice.call(child.attributes);
            for (var j = 0; j < attributes.length; j++) {
                var name = attributes[j].name.toLowerCase();
                var value = attributes[j].value || '';
                if (allowedAttributes.indexOf(name) === -1 || /^\s*javascript:/i.test(value)) {
                    child.removeAttribute(attributes[j].name);
                }
            }
            clean(child);
        }
    }

    function sanitizeHtml(html) {
        if (html === null || html === undefined) return html;
        if (typeof html !== 'string') return html;
        // parsed in a separate inert document so nothing runs or loads while we clean it
        var doc = document.implementation.createHTMLDocument('');
        doc.body.innerHTML = html;
        clean(doc.body);
        return doc.body.innerHTML;
    }

    var originalDialog = bootbox.dialog;
    bootbox.dialog = function (options) {
        if (options) {
            options.message = sanitizeHtml(options.message);
            options.title = sanitizeHtml(options.title);
        }
        return originalDialog.apply(this, arguments);
    };
})();

function pagerViewModel(args) {
    args = args || {};
    var self = this;

    self.pageSize = ko.observable(args.pageSize || 30);
    self.pages = ko.observable(args.pages || 1);
    self.currentPage = ko.observable(args.currentPage || 1);
    self.pauseNavigation = ko.observable(false);
    self.totalRecords = ko.observable(0);
    self.autoPage = ko.observable(args.autoPage === true ? true : false);
    self.pageSizeOptions = ko.observableArray([1, 10, 30, 50, 100, 150, 200, 500]);

    self.sortColumn = ko.observable();
    self.sortDescending = ko.observable();

    self.isFirstPage = ko.computed(function () {
        var self = this;
        return self.currentPage() == 1;
    }, self);

    self.isLastPage = ko.computed(function () {
        var self = this;
        return self.currentPage() == self.pages();
    }, self);

    self.currentPage.subscribe(function (newValue) {
        if (newValue > self.pages()) self.currentPage(self.pages() == 0 ? 1 : self.pages());
        if (newValue < 1) self.currentPage(1);
    });

    self.previous = function () {
        if (!self.pauseNavigation() && !self.isFirstPage() && !isNaN(self.currentPage())) self.currentPage(Number(self.currentPage()) - 1);
    };

    self.next = function () {
        if (!self.pauseNavigation() && !self.isLastPage() && !isNaN(self.currentPage())) self.currentPage(Number(self.currentPage()) + 1);
    };

    self.first = function () {
        if (!self.pauseNavigation()) self.currentPage(1);
    };

    self.last = function () {
        if (!self.pauseNavigation()) self.currentPage(self.pages());
    };

    self.changeSort = function (sort) {
        if (self.sortColumn() == sort) {
            self.sortDescending(!self.sortDescending());
        } else {
            self.sortDescending(false);
        }
        self.sortColumn(sort);
        if (self.currentPage() != 1) {
            self.currentPage(1);
        }
    };

    self.pageSize.subscribe(function () {
        self.updatePages();
        self.currentPage(1);
    });

    self.totalRecords.subscribe(function () {
        self.updatePages();
    });

    self.updatePages = function () {
        if (self.autoPage()) {
            var pages = self.totalRecords() == self.pageSize() ? (self.totalRecords() / self.pageSize()) : (self.totalRecords() / self.pageSize()) + 1;
            self.pages(Math.floor(pages));
        }
    };

}

// Icon for a report type in report and dashboard lists, including the newer chart types
var reportTypeIcon = function (type) {
    type = ko.unwrap(type) || '';
    if (type.indexOf('Map') === 0) return 'fa-globe';
    var icons = {
        List: 'fa-file', Summary: 'fa-th-list', Matrix: 'fa-th', Pivot: 'fa-random', Single: 'fa-window-maximize', Html: 'fa-code',
        Bar: 'fa-bar-chart', Pie: 'fa-pie-chart', Line: 'fa-line-chart', Combo: 'fa-signal', Treemap: 'fa-window-restore', HeatMap: 'fa-map',
        Gauge: 'fa-tachometer', Funnel: 'fa-filter', Scatter: 'fa-braille', Radar: 'fa-snowflake-o', Polar: 'fa-bullseye',
        Sunburst: 'fa-sun-o', Waterfall: 'fa-sort-amount-desc'
    };
    return icons[type] || 'fa-file-o';
};

// Access summary for a report, folder or dashboard row
var accessBadges = function (item, root) {
    var read = function () {
        for (var i = 0; i < arguments.length; i++) {
            if (item && item[arguments[i]] !== undefined) return ko.unwrap(item[arguments[i]]) || '';
        }
        return '';
    };
    var access = root && root.manageAccess ? root.manageAccess : null;
    var nameOf = function (list, id) {
        var items = list ? ko.unwrap(list) : null;
        var match = _.find(items || [], function (x) { return ko.unwrap(x.value !== undefined ? x.value : x.id) == id; });
        return match ? (ko.unwrap(match.text) || id) : id;
    };
    var names = function (value, list) {
        return _.map(String(value).split(','), function (id) { return nameOf(list, id.trim()); }).join(', ');
    };
    var badges = [];
    // tooltips read as plain sentences: who can do what with this report, folder or dashboard
    var thing = item && (item.reportId !== undefined || item.ReportId !== undefined) ? 'report' : item && item.FolderName !== undefined ? 'folder' : 'dashboard';
    var add = function (icons, title, value, list, anyText, anyTitle) {
        if (!value && !anyText) return;
        var text = value ? names(value, list) : anyText;
        badges.push({ icons: icons, title: value ? title(text) : anyTitle, text: text, restricted: !!value });
    };
    var users = access ? access.users : null, roles = access ? access.userRoles : null;
    var clients = root ? root.clientIdOptions : null;
    var inRoles = function (text) { return 'Users in the ' + text + (text.indexOf(',') >= 0 ? ' roles' : ' role'); };
    // once any user or role is picked only they have access, so "everyone" shows only when nothing is picked
    var anyPicked = _.some(['UserId', 'userId', 'ViewOnlyUserId', 'viewOnlyUserId', 'DeleteOnlyUserId', 'deleteOnlyUserId',
        'UserRoles', 'userRole', 'userRoles', 'ViewOnlyUserRoles', 'viewOnlyUserRole', 'viewOnlyUserRoles',
        'DeleteOnlyUserRoles', 'deleteOnlyUserRole', 'deleteOnlyUserRoles'], function (k) { return item && ko.unwrap(item[k]); });
    if (!anyPicked) badges.push({ icons: 'fa-globe', title: 'Anyone can view, edit or delete this ' + thing, text: 'Everyone', restricted: false });
    add('fa-user', function (t) { return t + ' can view and edit this ' + thing; }, read('UserId', 'userId'), users);
    add('fa-lock fa-user', function (t) { return t + ' can view this ' + thing + ', but not edit or delete it'; }, read('ViewOnlyUserId', 'viewOnlyUserId'), users);
    add('fa-trash fa-user', function (t) { return t + ' can delete this ' + thing; }, read('DeleteOnlyUserId', 'deleteOnlyUserId'), users);
    add('fa-key', function (t) { return inRoles(t) + ' can view and edit this ' + thing; }, read('UserRoles', 'userRole', 'userRoles'), roles);
    add('fa-lock fa-key', function (t) { return inRoles(t) + ' can view this ' + thing + ', but not edit or delete it'; }, read('ViewOnlyUserRoles', 'viewOnlyUserRole', 'viewOnlyUserRoles'), roles);
    add('fa-trash fa-key', function (t) { return inRoles(t) + ' can delete this ' + thing; }, read('DeleteOnlyUserRoles', 'deleteOnlyUserRole', 'deleteOnlyUserRoles'), roles);
    var clientLabel = root && root.clientIdLabelText ? ko.unwrap(root.clientIdLabelText) : 'Client Id';
    add('fa-building-o', function (t) { return 'Only available to ' + clientLabel + ' ' + t; }, read('ClientId', 'clientId'), clients);
    return badges;
};

var manageAccess = function (options) {
    var buildList = function (array) { return _.map(array || [], function (x) { return { selected: ko.observable(false), value: ko.observable(x.id ? x.id : x), text: x.text ? x.text : x, category: x.category || null }; }) };
    var access = {
        clientId: ko.observable(),
        clientIdToAdd: ko.observable(''),
        users: ko.observableArray(buildList(options.users)),
        userRoles: ko.observableArray(buildList(options.userRoles)),
        viewOnlyUsers: ko.observableArray(buildList(options.users)),
        viewOnlyUserRoles: ko.observableArray(buildList(options.userRoles)),
        deleteOnlyUsers: ko.observableArray(buildList(options.users)),
        deleteOnlyUserRoles: ko.observableArray(buildList(options.userRoles)),
        isUserRestricted: function () { return _.some([this.users, this.viewOnlyUsers, this.deleteOnlyUsers], function (l) { return _.some(l(), function (x) { return x.selected(); }); }); },
        showManageUsers: ko.observable(false),
        showViewUsers: ko.observable(false),
        showDeleteUsers: ko.observable(false),
        showManageRoles: ko.observable(false),
        showViewRoles: ko.observable(false),
        showDeleteRoles: ko.observable(false),
        toggleManageUsers: function () { this.showManageUsers(!this.showManageUsers()); },
        toggleViewUsers: function () { this.showViewUsers(!this.showViewUsers()); },
        toggleDeleteUsers: function () { this.showDeleteUsers(!this.showDeleteUsers()); },
        toggleManageRoles: function () { this.showManageRoles(!this.showManageRoles()); },
        toggleViewRoles: function () { this.showViewRoles(!this.showViewRoles()); },
        toggleDeleteRoles: function () { this.showDeleteRoles(!this.showDeleteRoles()); },
        selectedClientIds: function () {
            var v = access.clientId();
            return v ? String(v).split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x.length; }) : [];
        },
        addClientId: function (id) {
            if (!id) return;
            var list = access.selectedClientIds();
            if (list.indexOf(id) < 0) { list.push(id); access.clientId(list.join(',')); }
            access.clientIdToAdd('');
        },
        removeClientId: function (id) {
            access.clientId(access.selectedClientIds().filter(function (x) { return x !== id; }).join(','));
        },
        getAsList: function (x) {
            var list = '';
            _.forEach(x(), function (e) { if (e.selected()) list += (list ? ',' : '') + e.value(); });
            return list;
        },
        setupList: function (x, value) {
            _.forEach(x(), function (e) { e.selected(false); });

            var valueArray = value ? value.split(',').filter(function(v) { return v.trim(); }) : [];

            _.forEach(valueArray, function (id) {
                var existingItem = _.find(x(), function (e) { return e.value() === id; });

                if (existingItem) {
                    existingItem.selected(true);
                } else {
                    var newItem = {
                        selected: ko.observable(true),
                        value: ko.observable(id),
                        text: id,
                        category: null
                    };
                    x.push(newItem);
                }
            });
        },
        matchAndSelect: function (items, ids) {
            _.forEach(items(), function (item) {
                if (ids.indexOf(item.value()) >= 0) {
                    item.selected(true);
                }
            });
        },
        addMissingAndSelect: function (items, ids, category) {
            _.forEach(items(), function (e) { e.selected(false); });
            _.forEach(ids, function (id) {
                var existingItem = _.find(items(), function (item) { return item.value() === id; });

                if (!existingItem) {
                    var newItem = {
                        selected: ko.observable(true),
                        value: ko.observable(id),
                        text: id,
                        category: category || null
                    };
                    items.push(newItem);
                } else {
                    existingItem.selected(true);
                }
            });
        },
        isDashboard: ko.observable(options.isDashboard == true ? true : false)
    };

    access.applyDefaultSettings = function () {
        var userSettings = options.userSettings;
        if (userSettings) {
            access.clientId(options.userSettings.newReportClientId || options.userSettings.clientId);
            var editUserIds = userSettings.newReportEditUserId ? userSettings.newReportEditUserId.split(',') : [];
            var viewUserIds = userSettings.newReportViewUserId ? userSettings.newReportViewUserId.split(',') : [];
            var editUserRoles = userSettings.newReportEditUserRoles ? userSettings.newReportEditUserRoles.split(',') : [];
            var viewUserRoles = userSettings.newReportViewUserRoles ? userSettings.newReportViewUserRoles.split(',') : [];

            var currentUserId = userSettings.currentUserId;
            if (currentUserId && editUserIds.indexOf(currentUserId) === -1) {
                editUserIds.push(currentUserId);
            }

            access.addMissingAndSelect(access.users, editUserIds);
            access.addMissingAndSelect(access.deleteOnlyUsers, editUserIds);
            access.addMissingAndSelect(access.userRoles, editUserRoles);
            access.addMissingAndSelect(access.deleteOnlyUserRoles, editUserRoles);
            access.addMissingAndSelect(access.viewOnlyUsers, viewUserIds);
            access.addMissingAndSelect(access.viewOnlyUserRoles, viewUserRoles);
        }
    }

    access.applyDefaultSettings();

    // Share-dialog view: one row per user or role with its highest permission, written back to the view/manage/delete lists
    var shareSets = {
        user: { view: access.viewOnlyUsers, edit: access.users, del: access.deleteOnlyUsers },
        role: { view: access.viewOnlyUserRoles, edit: access.userRoles, del: access.deleteOnlyUserRoles }
    };
    var findShareItem = function (list, value) { return _.find(list(), function (x) { return x.value() === value; }); };
    var isShared = function (list, value) { var item = findShareItem(list, value); return !!(item && item.selected()); };
    var setShared = function (list, value, text, on) {
        var item = findShareItem(list, value);
        if (!item) {
            if (!on) return;
            item = { selected: ko.observable(false), value: ko.observable(value), text: text || value, category: null };
            list.push(item);
        }
        item.selected(on);
    };
    access.setShareLevel = function (kind, value, text, level) {
        var set = shareSets[kind];
        setShared(set.view, value, text, level === 'view');
        setShared(set.edit, value, text, level === 'edit' || level === 'delete');
        setShared(set.del, value, text, level === 'delete');
    };
    access.shareLevels = function () {
        var levels = [{ id: 'view', text: 'Can view' }, { id: 'edit', text: 'Can edit' }];
        if (!access.isDashboard()) levels.push({ id: 'delete', text: 'Can edit & delete' });
        return levels;
    };
    access.members = ko.pureComputed(function () {
        var members = [];
        _.forEach(['user', 'role'], function (kind) {
            var set = shareSets[kind], seen = {};
            _.forEach([set.del, set.edit, set.view], function (list) {
                _.forEach(list(), function (x) {
                    var value = x.value();
                    if (!x.selected() || seen[value]) return;
                    seen[value] = true;
                    var current = isShared(set.del, value) ? 'delete' : isShared(set.edit, value) ? 'edit' : 'view';
                    members.push({
                        kind: kind, value: value, text: x.text,
                        level: ko.pureComputed({ read: function () { return current; }, write: function (level) { access.setShareLevel(kind, value, x.text, level); } })
                    });
                });
            });
        });
        return members;
    });
    access.removeMember = function (member) {
        var set = shareSets[member.kind];
        _.forEach([set.view, set.edit, set.del], function (list) { setShared(list, member.value, member.text, false); });
    };
    access.shareQuery = ko.observable('');
    access.shareLevel = ko.observable('view');
    access.shareFocused = ko.observable(false);
    var shareBlurTimer = null;
    access.shareFocus = function () { clearTimeout(shareBlurTimer); access.shareFocused(true); return true; };
    access.shareBlur = function () { shareBlurTimer = setTimeout(function () { access.shareFocused(false); }, 200); return true; };
    access.shareMatches = ko.pureComputed(function () {
        var q = (access.shareQuery() || '').trim().toLowerCase();
        if (!q && !access.shareFocused()) return [];
        var taken = {};
        _.forEach(access.members(), function (m) { taken[m.kind + '|' + m.value] = true; });
        var candidates = _.map(access.users(), function (x) { return { kind: 'user', value: x.value(), text: x.text, category: x.category }; })
            .concat(_.map(access.userRoles(), function (x) { return { kind: 'role', value: x.value(), text: x.text, category: null }; }));
        return _.take(_.filter(candidates, function (c) {
            return !taken[c.kind + '|' + c.value] && String(c.text || '').toLowerCase().indexOf(q) >= 0;
        }), 8);
    });
    access.addMember = function (candidate) {
        access.setShareLevel(candidate.kind, candidate.value, candidate.text, access.shareLevel());
        access.shareQuery('');
    };
    access.shareKeydown = function (data, e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            var first = access.shareMatches()[0];
            if (first) access.addMember(first);
            return false;
        }
        if (e.key === 'Escape') { access.shareQuery(''); access.shareFocused(false); return false; }
        return true;
    };
    var wantRestricted = ko.observable(false);
    access.generalAccess = ko.pureComputed({
        read: function () { return access.members().length || wantRestricted() ? 'restricted' : 'everyone'; },
        write: function (v) {
            wantRestricted(v === 'restricted');
            if (v === 'everyone') _.forEach(access.members(), access.removeMember);
        }
    });

    access.groupedUsers = ko.computed(function () {
        var hasCategory = access.users().some(function (u) { return u.category; });
        if (!hasCategory) return [];

        var groupedUsers = _.groupBy(access.users(), 'category');
        return Object.keys(groupedUsers).map(function (cat) {
            return {
                category: cat || 'Uncategorized',
                show: ko.observable(false),
                users: ko.observableArray(groupedUsers[cat])
            };
        });
    });

    access.groupedViewOnlyUsers = ko.computed(function () {
        var hasCategory = access.viewOnlyUsers().some(function (u) { return u.category; });
        if (!hasCategory) return [];

        var groupedViewOnlyUsers = _.groupBy(access.viewOnlyUsers(), 'category');
        return Object.keys(groupedViewOnlyUsers).map(function (cat) {
            return {
                category: cat || 'Uncategorized',
                show: ko.observable(false),
                viewOnlyUsers: ko.observableArray(groupedViewOnlyUsers[cat])
            };
        });
    });

    access.groupedDeleteOnlyUsers = ko.computed(function () {
        var hasCategory = access.deleteOnlyUsers().some(function (u) { return u.category; });
        if (!hasCategory) return [];

        var groupedDeleteOnlyUsers = _.groupBy(access.deleteOnlyUsers(), 'category');
        return Object.keys(groupedDeleteOnlyUsers).map(function (cat) {
            return {
                category: cat || 'Uncategorized',
                show: ko.observable(false),
                deleteOnlyUsers: ko.observableArray(groupedDeleteOnlyUsers[cat])
            };
        });
    });

    return access;
};

function generateUniqueId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}
function WidgetUniqueId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 9);
}

function formatSqlHtml(sql) {
    var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    var tokens = [], i = 0, n = sql.length;
    var readUntil = function (close, escapeDouble) {
        var j = i + 1;
        while (j < n) {
            if (sql[j] === close) {
                if (escapeDouble && sql[j + 1] === close) { j += 2; continue; }
                return j + 1;
            }
            j++;
        }
        return n;
    };
    while (i < n) {
        var c = sql[i], j;
        if (c === "'") { j = readUntil("'", true); tokens.push({ t: 'str', v: sql.slice(i, j) }); i = j; }
        else if (c === '[') { j = readUntil(']', true); tokens.push({ t: 'id', v: sql.slice(i, j) }); i = j; }
        else if (c === '"' || c === '`') { j = readUntil(c, true); tokens.push({ t: 'id', v: sql.slice(i, j) }); i = j; }
        else if (c === '-' && sql[i + 1] === '-') { j = sql.indexOf('\n', i); j = j < 0 ? n : j; tokens.push({ t: 'cmt', v: sql.slice(i, j) }); i = j; }
        else if (c === '/' && sql[i + 1] === '*') { j = sql.indexOf('*/', i + 2); j = j < 0 ? n : j + 2; tokens.push({ t: 'cmt', v: sql.slice(i, j) }); i = j; }
        else if (/\s/.test(c)) { j = i; while (j < n && /\s/.test(sql[j])) j++; tokens.push({ t: 'ws', v: ' ' }); i = j; }
        else if (/[A-Za-z_@#]/.test(c)) { j = i; while (j < n && /[\w@#$]/.test(sql[j])) j++; tokens.push({ t: 'word', v: sql.slice(i, j) }); i = j; }
        else { tokens.push({ t: 'p', v: c }); i++; }
    }

    var keywords = ['SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE', 'BETWEEN', 'EXISTS', 'ORDER', 'GROUP', 'BY', 'HAVING',
        'LIMIT', 'OFFSET', 'FETCH', 'NEXT', 'ROWS', 'ONLY', 'TOP', 'ON', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL', 'CROSS', 'APPLY', 'AS',
        'DISTINCT', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'UNION', 'ALL', 'EXCEPT', 'INTERSECT', 'WITH', 'ASC', 'DESC', 'OVER', 'PARTITION',
        'CAST', 'CONVERT', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'DECLARE', 'SET', 'EXEC', 'INTO', 'VALUES', 'INSERT', 'UPDATE', 'DELETE'];
    var joinPrefix = ['LEFT', 'RIGHT', 'INNER', 'FULL', 'CROSS', 'OUTER'];
    var out = [], stack = [{ query: false, inSelect: false }], betweenPending = false;
    var top = function () { return stack[stack.length - 1]; };
    var level = function () { var l = 0; stack.forEach(function (s) { if (s.query) l++; }); return Math.max(l - 1, 0); };
    var pad = function (extra) { return '    '.repeat(level() + (extra || 0)); };
    var lastIsBreak = function () { return out.length === 0 || /\n\s*$/.test(out[out.length - 1].v); };
    var emit = function (v, cls) { out.push({ v: v, cls: cls }); };
    var newline = function (extra) {
        while (out.length && out[out.length - 1].v === ' ') out.pop();
        if (out.length) emit('\n' + pad(extra));
    };
    var nextWord = function (k) { for (var m = k + 1; m < tokens.length; m++) { if (tokens[m].t === 'ws') continue; return tokens[m].t === 'word' ? tokens[m].v.toUpperCase() : ''; } return ''; };
    var prevWord = function (k) { for (var m = k - 1; m >= 0; m--) { if (tokens[m].t === 'ws') continue; return tokens[m].t === 'word' ? tokens[m].v.toUpperCase() : ''; } return ''; };

    tokens.forEach(function (tk, k) {
        if (tk.t === 'ws') { if (!lastIsBreak()) emit(' '); return; }
        if (tk.t === 'str') { emit(tk.v, 'sql-str'); return; }
        if (tk.t === 'cmt') { emit(tk.v, 'sql-cmt'); if (tk.v.indexOf('--') === 0) newline(); return; }
        if (tk.t === 'p') {
            if (tk.v === '(') { emit('('); stack.push({ query: false, inSelect: false }); return; }
            if (tk.v === ')') { var closed = stack.length > 1 ? stack.pop() : null; if (closed && closed.query) newline(); emit(')'); return; }
            if (tk.v === ',' && top().query && top().inSelect) { emit(','); newline(1); return; }
            if (tk.v === ';') { emit(';'); emit('\n\n'); stack = [{ query: false, inSelect: false }]; return; }
            emit(tk.v); return;
        }
        if (tk.t === 'id') { emit(tk.v); return; }
        var w = tk.v.toUpperCase(), q = top().query, prev = prevWord(k), next = nextWord(k);
        var isKw = keywords.indexOf(w) >= 0;
        if (w === 'SELECT') {
            if (top().query || prev === 'UNION' || prev === 'ALL' || prev === 'EXCEPT' || prev === 'INTERSECT') { if (!top().query) top().query = true; }
            else top().query = true;
            top().inSelect = true;
            newline();
        }
        else if (q && w === 'FROM' && prev !== 'DISTINCT') { top().inSelect = false; newline(); }
        else if (q && (w === 'WHERE' || w === 'HAVING' || w === 'UNION' || w === 'EXCEPT' || w === 'INTERSECT' || w === 'OFFSET' || w === 'FETCH' || w === 'LIMIT')) { top().inSelect = false; if (!(w === 'FETCH' && prev === 'ROWS') && !(w === 'FETCH' && prev === 'ROW')) newline(); }
        else if (q && (w === 'GROUP' || w === 'ORDER') && next === 'BY') { top().inSelect = false; newline(); }
        else if (q && joinPrefix.indexOf(w) >= 0 && (next === 'JOIN' || next === 'OUTER' || next === 'APPLY') && joinPrefix.indexOf(prev) < 0) { newline(); }
        else if (q && w === 'JOIN' && joinPrefix.indexOf(prev) < 0) { newline(); }
        else if (q && !top().inSelect && (w === 'AND' || w === 'OR')) {
            if (w === 'AND' && betweenPending) betweenPending = false; else newline(1);
        }
        if (w === 'BETWEEN') betweenPending = true;
        emit(isKw ? w : tk.v, isKw ? 'sql-kw' : null);
    });

    var html = out.map(function (o) { return o.cls ? '<span class="' + o.cls + '">' + esc(o.v) + '</span>' : esc(o.v); }).join('');
    return html.replace(/^\s+/, '').replace(/\s+$/, '');
}

function formatReportCode(raw) {
    if (raw === null || raw === undefined || raw === '') return '';
    raw = String(raw).replace('{FROM}', 'FROM');
    var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    var queries = null;
    try {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') queries = Array.isArray(parsed) ? parsed : [parsed];
    } catch (e) { queries = null; }
    if (!queries) return formatSqlHtml(raw);
    return queries.map(function (q) {
        if (typeof q === 'string') return formatSqlHtml(q);
        var html = formatSqlHtml(q.sql || q.Sql || '');
        var params = q.parameters || q.Parameters || [];
        if (params && params.length) {
            var lines = params.map(function (p) {
                var key = p.Key !== undefined ? p.Key : p.key;
                var value = p.Value !== undefined ? p.Value : p.value;
                return '-- ' + key + ' = ' + (value === null || value === undefined ? 'NULL' : "'" + String(value).replace(/'/g, "''") + "'");
            });
            html += '\n\n<span class="sql-cmt">' + esc('-- Parameters\n' + lines.join('\n')) + '</span>';
        }
        return html;
    }).join('\n\n');
}

function copyReportCode(button) {
    var container = button && button.closest ? (button.closest('.modal-content') || document) : document;
    var codeEl = container.querySelector('.dr-sql-code') || document.querySelector('.dr-sql-code');
    if (!codeEl) return;
    var text = codeEl.innerText;
    var done = function () {
        if (!button) return;
        var original = button.innerHTML;
        button.innerHTML = '<i class="fa fa-check"></i> Copied';
        setTimeout(function () { button.innerHTML = original; }, 2000);
    };
    var fallback = function () {
        var area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.top = '-1000px';
        (button && button.closest ? (button.closest('.modal') || document.body) : document.body).appendChild(area);
        area.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        area.parentNode.removeChild(area);
        if (ok) done(); else if (window.toastr) toastr.error('Could not copy, please select the code and copy it manually');
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
}

function beautifySql(sql, htmlMode = true) {
    sql = sql.replace("{FROM}", "FROM");
    var _sql = sql;
    try {
        const keywords = [
            'SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'ORDER BY',
            'GROUP BY', 'HAVING', 'LIMIT', 'OFFSET', 'ON',
            'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'OUTER JOIN',
            'FULL OUTER JOIN', 'AS', 'DISTINCT', 'COUNT', 'SUM',
            'AVG', 'MAX', 'MIN', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END'
        ];

        if (htmlMode) {
            // Add spaces around keywords
            keywords.forEach(keyword => {
                sql = sql.replace(new RegExp('\\b' + keyword + '\\b', 'gi'), '<span class="keyword">' + keyword + '</span>');
            });
        }

        // Add line breaks after some keywords
        sql = sql.replace(/(SELECT|FROM|WHERE|GROUP BY|ORDER BY|HAVING)/gi, (htmlMode ? '<br>$1' : '\n$1'));

        // Indent nested queries
        let indentation = 0;
        sql = sql.replace(/\b(SELECT|FROM)\b/gi, (match, keyword) => {
            if (keyword === 'SELECT') {
                indentation++;
            }
            const indent = (htmlMode ? '&nbsp;' : ' ').repeat(indentation * 4);
            return htmlMode ? '<br>' + indent + '<span class="keyword">' + match + '</span>' : '\n' + indent + match;
        });
        sql = sql.replace(/\b((LEFT|RIGHT|INNER|OUTER|FULL OUTER) JOIN|ON)\b/gi, (match, keyword) => {
            if (keyword === 'ON') {
                if (indentation > 1) indentation--;
            }
            const indent = (htmlMode ? '&nbsp;' : ' ').repeat(indentation * 4);
            return htmlMode ? '<br>' + indent + '<span class="keyword">' + match + '</span>' : '\n' + indent + match;
        });

        // Put each field in SELECT on a separate line
        sql = sql.replace(/SELECT([\s\S]*?)FROM/gi, (match, fields) => {
            fields = fields.split(',').map(field => field.trim());
            const indent = (htmlMode ? '&nbsp;' : ' ').repeat(indentation * 4 + 4);
            return 'SELECT ' + fields.join((htmlMode ? ',<br>' : ',\n') + indent) + indent + (htmlMode ? '' : '\n') + 'FROM';
        });

        if (htmlMode) sql = sql.replaceAll('\\n', '<br>');
        return sql.trim();
    }
    catch {
        return _sql;
    }
}

ko.bindingHandlers.fieldSearch = {
    init: function (element, valueAccessor) {
        var search = valueAccessor();
        search.textQuery.setupFieldSearch(element, search.onPick);
    }
};

var columnHints = function (options) {
    var fallback = null;
    var requests = 0;
    var height = 300;
    var hints = new Tribute({
        autocompleteMode: true,
        allowSpaces: true,
        containerClass: 'tribute-container dr-hints',
        noMatchTemplate: '',
        replaceTextSuffix: options.suffix,
        menuItemLimit: 50,
        searchOpts: { skip: true },
        values: function (text, callback) {
            var request = ++requests;
            var show = function (items) { if (request === requests) callback(items); };
            find(text, function (items) {
                var word = (/\w+$/.exec(text) || [''])[0];
                if (items.length || options.wholeText || request !== requests || text.charAt(0) === '{' || !word || word === text) return show(items);
                var before = hints.range.getTextPrecedingCurrentSelection().replace(/\u00A0/g, ' ');
                fallback = before.slice(0, before.length - word.length);
                hints.current.mentionText = word;
                find(word, show);
            });
        },
        selectTemplate: options.selectTemplate || function () { return ''; },
        menuItemTemplate: function (item) { return item.original.html; }
    });

    function find(text, callback) {
        var query = columnHints.queryOf(text);
        if (query === null) return callback([]);
        options.find(query, function (items) { callback(columnHints.match(query, items)); }, hints.current.element);
    }

    function atCaret(findCaret) {
        return function () {
            var caret = findCaret.apply(hints.range, arguments);
            var body = document.body.getBoundingClientRect();
            var lineTop = caret.top - window.pageYOffset;
            var space = window.innerHeight - lineTop - 16;
            var above = space < 180 && lineTop > space;
            hints.menu.classList.toggle('dr-hints-above', above);
            height = Math.max(120, Math.min(300, above ? lineTop - 40 : space));
            if (getComputedStyle(document.body).position !== 'static') {
                caret.top = lineTop - body.top;
                caret.left = caret.left - window.pageXOffset - body.left;
            }
            return caret;
        };
    }

    var place = hints.range.positionMenuAtCaret;
    hints.range.isMenuOffScreen = function () { return {}; };
    hints.range.getTextAreaOrInputUnderlinePosition = atCaret(hints.range.getTextAreaOrInputUnderlinePosition);
    hints.range.getContentEditableCaretPosition = atCaret(hints.range.getContentEditableCaretPosition);
    hints.range.positionMenuAtCaret = function () {
        place.call(hints.range, false);
        hints.menu.style.maxHeight = height + 'px';
    };
    hints.range.getLastWordInText = function (text) {
        text = text.replace(/\u00A0/g, ' ');
        if (fallback !== null && text.indexOf(fallback) === 0 && /^\w+$/.test(text.slice(fallback.length))) return text.slice(fallback.length);
        fallback = null;
        return options.wholeText ? text : columnHints.wordBefore(text);
    };
    return hints;
};

columnHints.sqlWords = 'select from where and or not in is null like between case when then else end as sum count avg min max cast convert distinct over by order asc desc'.split(' ');

columnHints.wordBefore = function (text) {
    var brace = /\{[^{}\n]*$/.exec(text);
    if (brace) return brace[0];
    var phrase = (/[\w >]*$/.exec(text) || [''])[0];
    var last = (/\w+$/.exec(phrase) || [''])[0];
    if (!last) return '';
    var start = phrase.length - last.length;
    var word = /(\w+)([ >]+)$/;
    if (/^\d/.test(last) || (columnHints.sqlWords.indexOf(last.toLowerCase()) >= 0)) return last;
    for (var m = word.exec(phrase.slice(0, start)); m; m = word.exec(phrase.slice(0, start))) {
        if (/^\d/.test(m[1]) || columnHints.sqlWords.indexOf(m[1].toLowerCase()) >= 0) break;
        start = m.index;
    }
    return phrase.slice(start);
};

columnHints.queryOf = function (text) {
    var inBraces = (text || '').charAt(0) === '{';
    var query = _.trim((text || '').replace('{', '')).toLowerCase();
    if (!inBraces && (query.length < 2 || /^\d/.test(query) || columnHints.sqlWords.indexOf(query) >= 0)) return null;
    return query;
};

columnHints.match = function (query, items) {
    var words = query.split(/[\s>]+/).filter(Boolean);
    var matches = _.filter(items, function (x) {
        var name = (x.table + ' > ' + x.column).toLowerCase();
        return _.every(words, function (w) { return name.indexOf(w) >= 0; });
    });
    return _.sortBy(_.map(matches, function (x) {
        var name = x.table + ' > ' + x.column;
        return _.assign({
            key: '{' + name + '}',
            value: '{' + name + '}',
            html: '<b>' + _.escape(x.column) + '</b>' + (x.type ? '<span class="dr-tag dr-tag-type">' + _.escape(x.type) + '</span>' : '') + '<small>' + _.escape(x.table) + '</small>',
            name: x.column.toLowerCase(),
            rank: x.column.toLowerCase().indexOf(query) === 0 ? 0 : name.toLowerCase().indexOf(query) === 0 ? 1 : 2
        }, x.item);
    }), ['rank', 'name', 'key']);
};

var textQuery = function (options) {
    var self = this;
    self.disabled = false;
    self.queryItems = [];
    self.filterItems = [];
    self.filterField = null;
    if (window.currentUserId) {
        options.userId = window.currentUserId;
    }
    self.ParseQuery = function (token, text, pageSize) {
        return ajaxcall({
            noBlocking: true,
            url: options.apiUrl,
            data: {
                method: "/ReportApi/ParseQuery",
                model: JSON.stringify({
                    token: encodeURIComponent(token),
                    text: encodeURIComponent(text),
                    pageSize: pageSize || 7
                }),
                userid: options.userId
            }
        });
    }

    self.QueryMethods = [
        //{ value: 'Sum', key: '<span class="fa fa-flash"></span> Sum of', type: 'Function', searchKey: 'Sum of' },
        //{ value: 'Avg', key: '<span class="fa fa-flash"></span> Average of', type: 'Function', searchKey: 'Average of' },
        //{ value: 'Sum', key: '<span class="fa fa-flash"></span> Total of', type: 'Function', searchKey: 'Total of' },
        //{ value: 'Count', key: '<span class="fa fa-flash"></span> Count of', type: 'Function', searchKey: 'Count of' },
        //{ value: 'Percent', key: '<span class="fa fa-flash"></span> Percentage of', type: 'Function', searchKey: 'Percentage of' },
        //{ value: 'OrderBy', key: '<span class="fa fa-gear"></span> Order by', type: 'Order', searchKey: 'Order By' },
        //{ value: 'Bar', key: '<span class="fa fa-bar-chart"></span> as Bar Chart', type: 'ReportType', searchKey: 'as Bar Chart' },
        //{ value: 'Pie', key: '<span class="fa fa-pie-chart"></span> as Pie Chart', type: 'ReportType', searchKey: 'as Pie Chart' },
    ];

    self.FilterMethods = [
        //{ value: 'is', key: '<span class="fa fa-filter"></span> is', type: 'Filter', searchKey: 'is equal to' },
        //{ value: 'is not', key: '<span class="fa fa-filter"></span> is not', type: 'Filter', searchKey: 'is not equal to' },
    ];

    self.DateFilterMethods = [
        //{ value: 'Today', key: '<span class="fa fa-calendar"></span> for Today', operator: 'range', type: 'DateFilter', searchKey: 'for Today' },
        //{ value: 'Yesterday', key: '<span class="fa fa-calendar"></span> for Yesterday', operator: 'range', type: 'DateFilter', searchKey: 'for Yesterday' },
        //{ value: 'This Month', key: '<span class="fa fa-calendar"></span> for This Month', operator: 'range', type: 'DateFilter', searchKey: 'for This Month' },
        //{ value: 'Last Month', key: '<span class="fa fa-calendar"></span> for Last Month', operator: 'range', type: 'DateFilter', searchKey: 'for Last Month' },
        //{ value: 'This Year', key: '<span class="fa fa-calendar"></span> for This Year', operator: 'range', type: 'DateFilter', searchKey: 'for This Year' },
        //{ value: 'Last Year', key: '<span class="fa fa-calendar"></span> for Last Year', operator: 'range', type: 'DateFilter', searchKey: 'for Last Year' },
    ];

    self.getAggregate = function (columnId) {
        var func = 'Group';
        _.forEach(self.queryItems, function (x, i) {
            if (x.value == columnId) {
                if (i > 0 && self.queryItems[i - 1].type == 'Function') {
                    func = self.queryItems[i - 1].value;
                }
                return false;
            }
        });

        return func;
    }
    self.getFilters = function (columnId) {
        var filters = [];

        _.forEach(self.queryItems, function (x, i) {
            if (x.value == columnId && x.type === 'Field') {
                if (i < self.queryItems.length - 1 && self.queryItems[i + 1].type === 'DateFilter') {
                    var filter = self.queryItems[i + 1];
                    filters.push(filter);
                }
            }
        });

        return filters;
    };

    self.getReportType = function () {
        var reportType = _.find(self.queryItems, { type: 'ReportType' });
        if (reportType) {
            return reportType.value;
        }

        return (_.find(self.queryItems, { type: 'Function' })) ? 'Summary' : 'List';
    }

    self.resetQuery = function (searchReportFlag) {
        self.queryItems = [];
        self.filterItems = [];
        if (searchReportFlag) {
            document.getElementById("search-input").innerHTML = '';
        } else {
            document.getElementById("query-input").innerHTML = '';
        }
        
    }

    var tokenKey = 'token-key';
    var token = JSON.parse(localStorage.getItem(tokenKey));

    self.searchFields = {
        selectedOption: ko.observable(),
        url: options.apiUrl,
        headers: { "Authorization": "Bearer " + token },
        query: function (params) {
            return params.term ? {
                method: "/ReportApi/ParseQuery",
                model: JSON.stringify({
                    token: encodeURIComponent(params.term),
                    text: ''
                }),
                userid: options.userId
            } : null;
        },
        processResults: function (data) {
            if (data.d) results = data.d;
            var items = _.map(data, function (x) {
                return { id: x.fieldId, text: x.tableDisplay + ' > ' + x.fieldDisplay, type: 'Field', dataType: x.fieldType, foreignKey: x.foreignKey, tableId: x.tableId };
            });

            return {
                results: items
            };
        }
    }

    self.searchFunctions = {
        selectedOption: ko.observable(),
        url: options.apiUrl,
        headers: { "Authorization": "Bearer " + token },
        query: function (params) {
            return params.term ? {
                method: "/ReportApi/SearchFunction",
                model: JSON.stringify({
                    token: params.term,
                    text: ''
                })
            } : null;
        },
        processResults: function (data) {
            if (data.d) results = data.d;
            var items = _.map(data, function (x) {
                x.Parameters.forEach(function (p) {
                    p.selectedField = ko.observable();
                });
                return { id: x.Id, text: x.DisplayName || x.Name, type: 'Field', description: x.Description, functionType: x.functionType, name: x.Name, parameters: x.Parameters || []};
            });

            return {
                results: items
            };
        },
        templateResult: function (item) {
            if (!item.id) {
                return item.text;
            }

            var $result = $(
                '<div class="select2-result-repository clearfix">' +
                '   <div class="select2-result-repository__meta">' +
                '       <div class="select2-result-repository__title"><strong>' + item.text + '</strong></div>' +
                '       <div class="select2-result-repository__description"><small style="font-size:smaller;">' + item.description + '</small></div>' +
                '       <div class="select2-result-repository__description"><small style="font-size:smaller;">Parameters: ' + '</small></div>' +
                '   </div>' +
                '</div>'
            );

            if (item.parameters && item.parameters.length) {
                var $parametersList = $('<ul style="font-size:smaller;"></ul>'); // Making the list small
                item.parameters.forEach(function (param) {
                    var requiredText = param.Required ? ' (Required)' : '';
                    $parametersList.append('<li>' + param.DisplayName + ': ' + (param.Description || '') + requiredText + '</li>');
                });
                $result.append($parametersList); // Appending the list to the result
            }

            $result.append('</div></div>'); // Closing the main structure

            return $result;
        }
    }

    self.removeQueryItem = function (item) {
        if (!item) return;
        var i = self.queryItems.indexOf(item);
        if (i < 0) i = _.findIndex(self.queryItems, { 'value': item.value });
        if (i >= 0) self.queryItems.splice(i, 1);
    }

    self.addQueryItem = function (newItem, skipFilter) {
        var match = _.find(self.queryItems, { 'value': newItem.value });
        if (!match) {
            self.queryItems.push(newItem);
        }
    }

    self.usingFilter = function () {
        // Check if the user has typed "where" or "for" and add filter methods
        var textInput = document.getElementById("query-input");
        var inputText = textInput.textContent.toLowerCase().trim();
        var filterTexts = ['where ', 'when ', 'for ', 'is ', 'is not ', 'equal to ']
        var containsFilter = false;

        var containsFilter = _.some(filterTexts, function (filter) {
            return _.includes(inputText, filter);
        });

        return containsFilter;
    }

    self.detectFilterTrigger = function (text) {
        var triggers = ['where', 'when', 'for', 'is', 'is not', 'equal to', 'between', 'greater than', 'less than'];
        return triggers.find(trigger => text.toLowerCase().includes(trigger));
    };

    self.getLastField = function () {
        return _.findLast(self.queryItems, { type: 'Field' }) || null;
    };

    self.getTributeAttributes = function (options) {
        options = options || { concatFilterAndQuery: true, wrapText: false };

        var tributeAttributes = {
            allowSpaces: true,
            autocompleteMode: options.searchReportFlag == true ? false : true,
            noMatchTemplate: "",
            searchOpts: {
                skip: true, // Disable the default matching
                extract: function (el) {
                    return el.searchKey; // Use stripped key for matching
                }
            },
            values: function (token, callback) {
                if (!token || !token.trim()) return;

                if (options.searchLookupFilter === true) {
                    self.SearchLookup(token, "").done(function (results) {
                        if (results.d) results = results.d;
                        var items = _.map(results, function (x) {
                            return { value: x.id, key: x.text, text: x.text };
                        });

                        callback(items);
                    });
                    return;
                }

                if (token == "=" || token == ">" || token == "<") return;                
                self.ParseQuery(token, "").done(function (results) {
                    if (results.d) results = results.d;
                    var items = _.map(results, function (x) {
                        var item = { value: x.fieldId, key: x.tableDisplay + ' > ' + x.fieldDisplay, type: 'Field', dataType: x.fieldType, foreignKey: x.foreignKey, searchKey: x.tableDisplay + ' > ' + x.fieldDisplay };
                        if (options.wrapText) {
                            item.key = `{${item.key}}`;
                        }
                        return item;
                    });
                    if (options.concatFilterAndQuery) {
                        var lastField = self.getLastField();
                        if (self.detectFilterTrigger(token) && lastField != null) 
                        {
                            if (lastField.dataType == 'DateTime') {
                                items = self.DateFilterMethods;
                            }
                        } else {
                            items = items.concat(self.QueryMethods);
                            items = items.concat(self.FilterMethods);
                        }
                    }                   
                    callback(items);
                });
            },
            selectTemplate: function (item) {
                if (typeof item === "undefined") return null;
                if (this.range.isContentEditable(this.current.element)) {
                    return (
                        '<span contenteditable="false"><a>' +
                        item.original.key +
                        "</a></span>"
                    );
                }

                return item.original.value;
            },
            menuItemTemplate: function (item) {
                return item.string;
            }
        };

        return tributeAttributes;
    }

     self.patchTributeForSpaces = function (tribute) {
        tribute.allowSpaces = true;
        tribute._noMatch = false;

        tribute.range.getLastWordInText = function (text) {
            text = text.replace(/\u00A0/g, ' ');

            if (tribute._noMatch) {
                var gtIndex = text.lastIndexOf('>');
                if (gtIndex !== -1) {
                    var beforeGt = text.substring(0, gtIndex).replace(/\s+$/, '');
                    var tableStart = beforeGt.search(/\S+\s*$/);
                    if (tableStart === -1) tableStart = 0;
                    var raw = text.substring(tableStart).trim();
                    return raw.replace(/^[^\w]+/, '');
                }
                var words = text.split(' ');
                var last = words[words.length - 1];
                return last.replace(/^[^\w]+/, '').trim();
            }

            var segments = text.split(/  +/);
            var last = segments[segments.length - 1].trim();
            return last.replace(/^[^\w]+/, '');
        };
    }

    self.findColumns = function (query, callback) {
        var search = function (token) {
            return self.ParseQuery(token, '', 50).then(function (results) { return results.d || results; });
        };
        var words = query.split(/[\s>]+/).filter(Boolean);
        search(query || ' > ').then(function (results) {
            return results.length || words.length < 2 ? results : search(_.maxBy(words, 'length'));
        }).done(function (results) {
            callback(_.map(results, function (x) {
                return {
                    table: x.tableDisplay || '',
                    column: x.fieldDisplay || '',
                    type: x.fieldType,
                    item: { value: x.fieldId, tableId: x.tableId, type: 'Field', dataType: x.fieldType, foreignKey: x.foreignKey, searchKey: x.tableDisplay + ' > ' + x.fieldDisplay }
                };
            }));
        });
    };

    self.setupFieldSearch = function (element, onPick) {
        var search = new columnHints({ wholeText: true, suffix: '', find: self.findColumns });
        search.attach(element);
        element.addEventListener('tribute-replaced', function (e) {
            element.value = '';
            onPick(e.detail.item.original.value, e.detail.item.original);
        });
        ko.utils.domNodeDisposal.addDisposeCallback(element, function () { search.hideMenu(); });
    };

    self.setupHints = function () {
        var hintInputs = Array.from(document.querySelectorAll(".hint-input"));
        if (self._hintsTribute) {
            hintInputs.forEach(function (el) {
                try { self._hintsTribute.detach(el); } catch (e) {}
                el.removeAttribute('data-tribute'); // detach uses setTimeout; clear synchronously
            });
            self._hintsTribute = null;
        }

        self._hintsTribute = new columnHints({
            find: self.findColumns,
            selectTemplate: function (item) {
                return item ? '<span contenteditable="false"><a>' + _.escape(item.original.key) + '</a></span>' : null;
            }
        });

        hintInputs.forEach(function (inputElement) {
            inputElement.removeAttribute('data-tribute'); // guard against any lingering attribute
            inputElement._currentTribute = self._hintsTribute;
            self._hintsTribute.attach(inputElement);

            if (!inputElement._tributeEventsAdded) {
                inputElement._tributeEventsAdded = true;

                inputElement.addEventListener("tribute-replaced", function (e) {
                    self.addQueryItem(e.detail.item.original, true);
                });

                inputElement.addEventListener("menuItemRemoved", function (e) {
                    self.removeQueryItem(e.detail.item.original);
                });

                inputElement.addEventListener('keydown', function (e) {
                    if (e.ctrlKey && e.keyCode === 32) {
                        var t = inputElement._currentTribute;
                        if (!t) return;
                        e.preventDefault();
                        inputElement.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                });
            }
        });

    }
    
    self.setupQuery = function () {
        var inputEl = document.getElementById("query-input");
        if (!inputEl) return;

        self.resetQuery();
        inputEl.innerText = "";

        if (inputEl.tribute) {
            return;
        }

        var tributeAttributes = self.getTributeAttributes({ concatFilterAndQuery: true });
        var tribute = new Tribute(tributeAttributes);
        self.patchTributeForSpaces(tribute);
        tribute.attach(inputEl);

        inputEl.addEventListener("tribute-replaced", function (e) {
            self.addQueryItem(e.detail.item.original);
        });

        inputEl.addEventListener("menuItemRemoved", function (e) {
            self.removeQueryItem(e.detail.item.original);
        });
    };


    self.setupSearch = function () {
        var searchInput = document.getElementById('search-input');

        if (searchInput && !searchInput.hasAttribute('data-tribute')) {
            var tributeAttributes = self.getTributeAttributes({ searchReportFlag: true });
            var tribute = new Tribute(tributeAttributes);
            tribute.attach(searchInput);

            searchInput.addEventListener("tribute-replaced", function (e) {
                    self.addQueryItem(e.detail.item.original);
                });

            searchInput.addEventListener("menuItemRemoved", function (e) {
                    self.removeQueryItem(e.detail.item.original);
                });

            searchInput.addEventListener('blur', function () {
                const vm = ko.dataFor(searchInput);
                if (vm && typeof vm.searchForReports === 'function') {
                    vm.searchForReports();
                }
            });

            searchInput.addEventListener('keydown', function (e) {
                if (e.key === 'Enter') {
                    e.preventDefault(); 
                    searchInput.blur();
                }
            });

        }
    }

    self.lookupSqlPrms = {};
    self.searchValues = [];
    self.initLookupQuery = function (field) {
        return ajaxcall({
            url: options.apiUrl,
            data: {
                method: "/ReportApi/GetLookupList",
                model: JSON.stringify({ fieldId: field.fieldId, addToken: true })
            }
        }).done(function (result) {
            if (result.d) { result = result.d; }
            if (result.result) { result = result.result; }
            self.lookupSqlPrms = {
                lookupSql: result.sql,
                connectKey: result.connectKey
            };
        });
    }

    self.SearchLookup = function (token, text) {
        return ajaxcall({
            type: 'POST',
            noBlocking: true,
            url: options.lookupListUrl,
            data: JSON.stringify({
                lookupSql: self.lookupSqlPrms.lookupSql,
                connectKey: self.lookupSqlPrms.connectKey,
                token: encodeURIComponent(token),
            })
        });
    }

    self._lookupTributes = self._lookupTributes || {};
    self._lookupOperatorSubs = self._lookupOperatorSubs || {};

    self.setupLookup = function (field, filter) {
        var candidateIds = [filter && filter.uiId, field && field.uiId].filter(function (x) { return !!x; });
        var uiId = candidateIds[0];
        var isMultiValue = function (op) { return op === 'in' || op === 'not in'; };
        var prefixes = ['C', 'F', 'M', 'P'];
        var filterInputs = [];
        candidateIds.forEach(function (id) {
            prefixes.forEach(function (p) {
                document.querySelectorAll('[id="ctl-' + p + '-' + id + '"]').forEach(function (el) {
                    if (filterInputs.indexOf(el) < 0) filterInputs.push(el);
                });
            });
        });

        filterInputs.forEach(function (el) {
            var existing = el._currentTribute || self._lookupTributes[uiId];
            if (existing) {
                try { existing.detach(el); } catch (e) { }
                el.removeAttribute('data-tribute');
                el._currentTribute = null;
            }
        });
        delete self._lookupTributes[uiId];

        if (filterInputs.length > 0) {
            var tributeAttributes = self.getTributeAttributes({ searchLookupFilter: true });
            var tribute = new Tribute(tributeAttributes);
            self.patchTributeForSpaces(tribute);
            self._lookupTributes[uiId] = tribute;

            tribute.attach(filterInputs);

            // initLookupQuery is per-field, not per-element — call it once.
            self.initLookupQuery(field);

            // Switching between a single value and a list operator must not carry the old picks over.
            if (self._lookupOperatorSubs[uiId]) {
                self._lookupOperatorSubs[uiId].dispose();
                delete self._lookupOperatorSubs[uiId];
            }
            if (filter && ko.isObservable(filter.Operator)) {
                var previousOperator = filter.Operator();
                self._lookupOperatorSubs[uiId] = filter.Operator.subscribe(function (newOperator) {
                    var wasMulti = isMultiValue(previousOperator);
                    previousOperator = newOperator;
                    if (wasMulti === isMultiValue(newOperator)) return;
                    self.queryItems = [];
                    filterInputs.forEach(function (el) { el.value = ''; });
                    if (ko.isObservable(filter.Value)) filter.Value('');
                    if (ko.isObservable(filter.ValueIn)) filter.ValueIn([]);
                });
            }

            filterInputs.forEach(function (filterInput) {
                // Always keep current references on the element so the single set of listeners
                // (added only once via _tributeEventsAdded) uses up-to-date instances when
                // the data operation changes.
                filterInput._lookupFilter = filter;
                filterInput._currentTribute = tribute;
                filterInput._currentQuery = self;

                if (!filterInput._tributeEventsAdded) {
                    filterInput._tributeEventsAdded = true;

                    filterInput.addEventListener('tribute-no-match', function () {
                        if (filterInput._currentTribute) filterInput._currentTribute._noMatch = true;
                    });

                    // NOTE: tribute-active-true intentionally not handled — see setupHints
                    // for full explanation of the race condition it causes.

                    filterInput.addEventListener("tribute-replaced", function (e) {
                        if (filterInput._currentTribute) filterInput._currentTribute._noMatch = false;
                        var f = filterInput._lookupFilter;
                        var multi = f && ko.isObservable(f.Operator) && isMultiValue(f.Operator());
                        if (f && ko.isObservable(f.Operator) && !multi) {
                            filterInput._currentQuery.queryItems = [];
                        }
                        filterInput._currentQuery.addQueryItem(e.detail.item.original);
                        if (multi) {
                            var items = filterInput._currentQuery.queryItems.map(function (x) { return x.text; });
                            f.Value(items.join(', '));
                            f.ValueIn(items);
                            filterInput.value = items.join(', ') + ', ';
                        }
                    });

                    filterInput.addEventListener("menuItemRemoved", function (e) {
                        filterInput._currentQuery.removeQueryItem(e.detail.item.original);
                    });

                    filterInput.addEventListener('blur', function () {
                        var f = filterInput._lookupFilter;
                        var q = filterInput._currentQuery;
                        if (f && q.queryItems.length > 0) {
                            var items = q.queryItems.map(x => x.text);
                            if (isMultiValue(f.Operator())) {
                                f.Value(items.join(', '));
                                f.ValueIn(items);
                            } else {
                                f.Value(items[items.length - 1]);
                            }
                        }
                    });

                    filterInput.addEventListener("input", function () {
                        if (!filterInput.value.trim()) {
                            filterInput._currentQuery.queryItems = [];
                            var f = filterInput._lookupFilter;
                            if (f) f.Value("");
                        }
                    });

                    filterInput.addEventListener('keydown', function (e) {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            filterInput.blur();
                        }
                        // Ctrl+Space: re-trigger search for the word at cursor.
                        if (e.ctrlKey && e.keyCode === 32) {
                            var t = filterInput._currentTribute;
                            if (!t) return;
                            e.preventDefault();
                            t._noMatch = true;
                            filterInput.dispatchEvent(new Event('input', { bubbles: true }));
                        }
                    });
                }
            });
        }
    }
}

window.toastr = (function () {
    const containerId = 'toast-container-bs5';
    let container = document.getElementById(containerId);

    if (!container) {
        container = document.createElement('div');
        container.id = containerId;
        container.className = 'position-fixed top-0 end-0 p-3';
        container.style.zIndex = 1055;
        container.style.pointerEvents = 'none';
        document.body.appendChild(container);
    }

    function show(message, type) {
        const alert = document.createElement('div');
        alert.className = `alert alert-${type} alert-dismissible fade show mb-2`;
        alert.role = 'alert';
        alert.style.pointerEvents = 'auto';
        alert.innerHTML = `
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        `;

        container.appendChild(alert);

        // Auto-dismiss after 3 seconds
        setTimeout(() => {
            alert.classList.remove('show');
            alert.classList.add('hide');
            setTimeout(() => alert.remove(), 300); // let fade out finish
        }, 3000);
    }

    return {
        success: (msg) => show(msg, 'success'),
        error: (msg) => show(msg, 'danger'),
        info: (msg) => show(msg, 'info'),
        warning: (msg) => show(msg, 'warning')
    };
})();

$.extend($.summernote.plugins, {
    'bgcolor': function (context) {
        var ui = $.summernote.ui;
        var $editor = context.layoutInfo.editor;
        var $editable = context.layoutInfo.editable;

        context.memo('button.bgcolor', function () {
            return ui.buttonGroup([
                ui.button({
                    contents: '<i class="fa fa-paint-brush"></i>',
                    tooltip: 'Cell Background Color',
                    click: function () {
                        var colorInput = $('<input type="color">');
                        colorInput.on('input', function () {
                            var color = $(this).val();
                            var rng = context.invoke('editor.createRange');
                            if (rng.isCollapsed()) {
                                var td = $(rng.sc).closest('td,th');
                                if (td.length) {
                                    td.css('background-color', color);
                                }
                                context.triggerEvent('change', $editable.html(), $editable);
                            }
                        });
                        colorInput.trigger('click');
                    }
                })
            ]).render();
        });
    }
});

$.extend($.summernote.plugins, {
    'tableresize': function (context) {
        var $editable = context.layoutInfo.editable;

        if (!document.getElementById('dnr-tableresize-style')) {
            var st = document.createElement('style');
            st.id = 'dnr-tableresize-style';
            st.textContent = '.note-editable .dnr-resize-anchor{position:relative;}';
            document.head.appendChild(st);
        }

        function makeResizable(table) {
            $(table).addClass('dnr-resize-anchor');

            $(table).find('th, td').each(function () {
                var $cell = $(this);

                if (!$cell.find('.resize-col').length) {
                    var $colHandle = $('<div class="resize-col"></div>').css({
                        position: 'absolute',
                        right: 0,
                        top: 0,
                        width: '5px',
                        cursor: 'col-resize',
                        userSelect: 'none',
                        height: '100%'
                    });
                    $cell.addClass('dnr-resize-anchor').append($colHandle);

                    $colHandle.on('mousedown', function (e) {
                        e.preventDefault();
                        var startX = e.pageX;
                        var startWidth = $cell.outerWidth();

                        $(document).on('mousemove.colresize', function (e) {
                            var newWidth = startWidth + (e.pageX - startX);
                            $cell.css('width', newWidth + 'px');
                        });

                        $(document).on('mouseup.colresize', function () {
                            $(document).off('.colresize');
                            context.triggerEvent('change', $editable.html(), $editable);
                        });
                    });
                }

                if (!$cell.find('.resize-row').length) {
                    var $rowHandle = $('<div class="resize-row"></div>').css({
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        height: '5px',
                        cursor: 'row-resize',
                        userSelect: 'none',
                        width: '100%'
                    });
                    $cell.append($rowHandle);

                    $rowHandle.on('mousedown', function (e) {
                        e.preventDefault();
                        var startY = e.pageY;
                        var startHeight = $cell.outerHeight();

                        $(document).on('mousemove.rowresize', function (e) {
                            var newHeight = startHeight + (e.pageY - startY);
                            $cell.css('height', newHeight + 'px');
                        });

                        $(document).on('mouseup.rowresize', function () {
                            $(document).off('.rowresize');
                            context.triggerEvent('change', $editable.html(), $editable);
                        });
                    });
                }
            });

            if (!$(table).find('.resize-corner').length) {
                var $cornerHandle = $('<div class="resize-corner"></div>').css({
                    position: 'absolute',
                    right: 0,
                    bottom: 0,
                    width: '10px',
                    height: '10px',
                    cursor: 'nwse-resize',
                    background: 'rgba(0,0,0,0.2)'
                });
                $(table).append($cornerHandle);

                $cornerHandle.on('mousedown', function (e) {
                    e.preventDefault();
                    var startX = e.pageX, startY = e.pageY;
                    var startWidth = $(table).outerWidth();
                    var startHeight = $(table).outerHeight();

                    $(document).on('mousemove.tableresize', function (e) {
                        var newWidth = startWidth + (e.pageX - startX);
                        var newHeight = startHeight + (e.pageY - startY);
                        $(table).css({
                            width: newWidth + 'px',
                            height: newHeight + 'px'
                        });
                    });

                    $(document).on('mouseup.tableresize', function () {
                        $(document).off('.tableresize');
                        context.triggerEvent('change', $editable.html(), $editable);
                    });
                });
            }
        }

        // hook into editor events
        $editable.on('mousedown', 'table', function () {
            makeResizable(this);
        });

        context.events = {
            'summernote.init': function () {
                $editable.find('table').each(function () {
                    makeResizable(this);
                });
            }
        };
    }
});
$.extend($.summernote.plugins, {
    'tablefullwidth': function (context) {
        var ui = $.summernote.ui;
        var $editable = context.layoutInfo.editable;

        context.memo('button.tablefullwidth', function () {
            return ui.button({
                contents: '<i class="fa fa-arrows-h"></i>',
                tooltip: 'Set Table Width 100%',
                click: function () {
                    var rng = context.invoke('editor.createRange');
                    var $table = null;

                    if (rng && rng.sc) {
                        $table = $(rng.sc).closest('table');
                    }

                    if (!$table || !$table.length) {
                        $table = $(rng.ec).closest('table');
                    }

                    if ($table && $table.length) {
                        $table.css({
                            width: '100%',
                            tableLayout: 'auto'
                        });
                        context.triggerEvent('change', $editable.html(), $editable);
                    }
                }
            }).render();
        });
    }
});
