/**
 * dataManager.js
 * Data Management Dashboard Module
 */

const DataManager = {
    state: {
        rawFiles: [],
        data: [],        // All loaded data
        filtered: [],    // Data after search/filter
        headers: [],     // Column headers
        selected: new Set(), // Set of selected _ids

        // Paging & Sorting
        page: 1,
        perPage: 25,
        sortCol: null,
        sortAsc: true,

        // Settings
        debounceTimer: null,
        visibleColumns: [] // Which columns to show
    },

    init() {
        this.cacheDOM();
        this.bindEvents();

        // Listen for tab changes
        window.addEventListener('tabChanged', (e) => {
            if (e.detail.tab === 'data-management') {
                this.renderTable();
            }
        });

        // Load any saved data
        this.loadFromStorage();
    },

    cacheDOM() {
        this.dom = {
            fileInput: document.getElementById('dm-file-input'),
            exportBtn: document.getElementById('dm-export-btn'),
            dedupeBtn: document.getElementById('dm-dedupe-btn'),

            searchBox: document.getElementById('dm-search'),
            perPageSelect: document.getElementById('dm-per-page'),

            tableContainer: document.getElementById('dm-table-container'),
            thead: document.getElementById('dm-thead'),
            tbody: document.getElementById('dm-tbody'),

            selectAllCb: document.getElementById('dm-select-all'),

            pagination: document.getElementById('dm-pagination'),
            pageInfo: document.getElementById('dm-page-info'),
            pageControls: document.getElementById('dm-page-controls')
        };
    },

    bindEvents() {
        // File Import
        if (this.dom.fileInput) {
            this.dom.fileInput.addEventListener('change', this.handleFileImport.bind(this));
        }

        // Search & Filter
        if (this.dom.searchBox) {
            this.dom.searchBox.addEventListener('input', Utils.debounce(() => {
                this.handleSearch(this.dom.searchBox.value);
            }, 300));
        }

        if (this.dom.perPageSelect) {
            this.dom.perPageSelect.addEventListener('change', (e) => {
                this.state.perPage = parseInt(e.target.value);
                this.state.page = 1;
                this.renderTable();
            });
        }

        // Actions
        if (this.dom.exportBtn) this.dom.exportBtn.addEventListener('click', this.handleExport.bind(this));
        if (this.dom.dedupeBtn) this.dom.dedupeBtn.addEventListener('click', this.handleDedupe.bind(this));

        // Sorting (Delegated to table header)
        if (this.dom.thead) {
            this.dom.thead.addEventListener('click', (e) => {
                const th = e.target.closest('th');
                if (!th || !th.dataset.col) return;
                this.handleSort(th.dataset.col);
            });
        }

        // Select All Handler
        if (this.dom.selectAllCb) {
            this.dom.selectAllCb.addEventListener('change', (e) => {
                const isChecked = e.target.checked;
                this.state.selected.clear();

                if (isChecked) {
                    // Select all currently filtered/visible data
                    this.state.filtered.forEach(row => this.state.selected.add(row._id));
                }

                this.renderTableRows(); // Re-render to update checkboxes
                this.updateActionButtons();
            });
        }

        // Delegated events for tbody (inline editing and selection logic)
        if (this.dom.tbody) {
            this.dom.tbody.addEventListener('change', (e) => {
                if (e.target.classList.contains('row-select')) {
                    const id = e.target.dataset.id;
                    if (e.target.checked) {
                        this.state.selected.add(id);
                    } else {
                        this.state.selected.delete(id);
                        if (this.dom.selectAllCb) this.dom.selectAllCb.checked = false;
                    }

                    const tr = e.target.closest('tr');
                    if (tr) tr.classList.toggle('selected', e.target.checked);

                    this.updateActionButtons();
                }
            });

            // Double click to inline edit
            this.dom.tbody.addEventListener('dblclick', (e) => {
                const td = e.target.closest('td');
                if (!td || !td.dataset.col || !td.dataset.id) return;
                this.enableInlineEdit(td);
            });
        }
    },

    handleFileImport(e) {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const content = event.target.result;
            try {
                const { headers, data } = Utils.parseCSV(content);

                if (data.length === 0) {
                    App.showToast('No data found in file', 'warning');
                    return;
                }

                // Merge headers
                this.state.headers = Array.from(new Set([...this.state.headers, ...headers]));

                // Add new data
                this.state.data = [...this.state.data, ...data];
                this.state.filtered = [...this.state.data];

                // Set default visible columns if not set
                if (this.state.visibleColumns.length === 0) {
                    this.state.visibleColumns = this.state.headers.slice(0, 6); // Show first 6 by default
                }

                App.showToast(`Imported ${data.length} records successfully`, 'success');

                // Reset view
                this.state.page = 1;
                this.state.sortCol = null;
                if (this.dom.searchBox) this.dom.searchBox.value = '';

                this.saveToStorage();

                // Only render if we are currently on the data-management tab
                if (App.currentTab === 'data-management') {
                    this.renderTable();
                }

                // Notify other modules that data was updated
                window.dispatchEvent(new CustomEvent('dataUpdated', { detail: { count: this.state.data.length } }));

            } catch (err) {
                console.error("Parse error:", err);
                App.showToast('Error parsing file format', 'error');
            }

            // Reset input so same file can be selected again if needed
            e.target.value = '';
        };

        reader.readAsText(file);
    },

    handleSearch(term) {
        if (!term) {
            this.state.filtered = [...this.state.data];
        } else {
            const lowerTerm = term.toLowerCase();
            this.state.filtered = this.state.data.filter(row => {
                return Object.values(row).some(val =>
                    val && String(val).toLowerCase().includes(lowerTerm)
                );
            });
        }

        this.state.page = 1;

        // Re-apply sorting if active
        if (this.state.sortCol) {
            this.applySorting();
        } else {
            this.renderTable();
        }
    },

    handleSort(column) {
        if (this.state.sortCol === column) {
            this.state.sortAsc = !this.state.sortAsc; // Toggle dir
        } else {
            this.state.sortCol = column;
            this.state.sortAsc = true;
        }

        this.applySorting();
        this.renderTable();
    },

    applySorting() {
        if (!this.state.sortCol) return;

        const col = this.state.sortCol;
        const asc = this.state.sortAsc;

        this.state.filtered.sort((a, b) => {
            let valA = a[col] || '';
            let valB = b[col] || '';

            // Try numeric sort if possible
            if (!isNaN(valA) && !isNaN(valB) && valA !== '' && valB !== '') {
                return asc ? Number(valA) - Number(valB) : Number(valB) - Number(valA);
            }

            // String sort
            valA = String(valA).toLowerCase();
            valB = String(valB).toLowerCase();

            if (valA < valB) return asc ? -1 : 1;
            if (valA > valB) return asc ? 1 : -1;
            return 0;
        });
    },

    handleDedupe() {
        if (this.state.data.length === 0) return;

        // Simple dedupe strategy based on Email or Phone if available
        // First see if we have these columns
        const emailCol = this.state.headers.find(h => h.toLowerCase().includes('email'));
        const phoneCol = this.state.headers.find(h => h.toLowerCase().includes('phone'));

        const primaryKey = emailCol || phoneCol;

        if (!primaryKey) {
            App.showToast('Need an "Email" or "Phone" column to reliably detect duplicates', 'warning');
            return;
        }

        const beforeCount = this.state.data.length;
        const seen = new Set();
        const dedupedData = [];
        const duplicateIds = new Set();

        this.state.data.forEach(row => {
            const val = row[primaryKey];
            if (!val) {
                dedupedData.push(row); // Keep rows without the key
                return;
            }

            const normalizedVal = val.toString().toLowerCase().trim();
            if (seen.has(normalizedVal)) {
                duplicateIds.add(row._id);
            } else {
                seen.add(normalizedVal);
                dedupedData.push(row);
            }
        });

        const removedCount = beforeCount - dedupedData.length;

        if (removedCount > 0) {
            if (confirm(`Found ${removedCount} duplicates based on "${primaryKey}". Remove them?`)) {
                this.state.data = dedupedData;
                // Clean up selections
                duplicateIds.forEach(id => this.state.selected.delete(id));

                // Re-apply current search
                if (this.dom.searchBox && this.dom.searchBox.value) {
                    this.handleSearch(this.dom.searchBox.value);
                } else {
                    this.state.filtered = [...this.state.data];
                    if (this.state.sortCol) this.applySorting();
                    this.renderTable();
                }

                this.saveToStorage();
                window.dispatchEvent(new CustomEvent('dataUpdated', { detail: { count: this.state.data.length } }));
                App.showToast(`Removed ${removedCount} duplicates`, 'success');
            }
        } else {
            App.showToast('No duplicates found', 'success');
        }
    },

    handleExport() {
        let toExport = [];

        if (this.state.selected.size > 0) {
            // Export selected
            toExport = this.state.filtered.filter(row => this.state.selected.has(row._id));
            App.showToast(`Exporting ${toExport.length} selected rows`);
        } else if (this.state.filtered.length > 0) {
            // Export all filtered
            toExport = this.state.filtered;
            App.showToast(`Exporting all ${toExport.length} rows`);
        } else {
            App.showToast('No data to export', 'warning');
            return;
        }

        Utils.exportCSV(toExport, `datamanager_export_${Utils.formatDate(new Date()).replace(/\s/g, '_')}.csv`);
    },

    enableInlineEdit(td) {
        const id = td.dataset.id;
        const col = td.dataset.col;
        const row = this.state.data.find(r => r._id === id);
        if (!row) return;

        const currentValue = row[col] || '';
        const input = document.createElement('input');
        input.type = 'text';
        input.value = currentValue;
        input.className = 'form-control form-control-sm border-primary';
        input.style.minWidth = '120px';
        input.style.margin = '-4px';

        const saveEdit = () => {
            const newValue = input.value.trim();
            if (newValue !== currentValue) {
                row[col] = newValue;
                this.saveToStorage();
                window.dispatchEvent(new CustomEvent('dataUpdated', { detail: { count: this.state.data.length } }));
            }
            // Re-render cell content
            td.innerHTML = '';
            td.textContent = row[col] || '';
            td.classList.remove('editing');
        };

        input.addEventListener('blur', saveEdit);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') saveEdit();
            if (e.key === 'Escape') {
                td.innerHTML = '';
                td.textContent = currentValue;
                td.classList.remove('editing');
            }
        });

        td.innerHTML = '';
        td.appendChild(input);
        td.classList.add('editing');
        input.focus();
    },

    renderTable() {
        this.renderHeaders();
        this.renderTableRows();
        this.updatePagination();
        this.updateActionButtons();
    },

    renderHeaders() {
        if (!this.dom.thead || this.state.headers.length === 0) return;

        const cols = this.state.visibleColumns.length > 0 ? this.state.visibleColumns : this.state.headers.slice(0, 6);

        let html = `<tr><th class="w-10"><input type="checkbox" id="dm-select-all" class="form-checkbox" ${this.state.selected.size > 0 && this.state.selected.size === this.state.filtered.length ? 'checked' : ''}></th>`;

        cols.forEach(col => {
            const isSorted = this.state.sortCol === col;
            const sortIcon = isSorted ? (this.state.sortAsc ? 'fa-sort-up text-primary' : 'fa-sort-down text-primary') : 'fa-sort text-gray-400';

            html += `<th data-col="${col}" class="cursor-pointer hover:bg-gray-100 transition-colors">
                <div class="flex align-center justify-between">
                    <span>${col}</span>
                    <i class="fa-solid ${sortIcon} ml-2 text-xs"></i>
                </div>
            </th>`;
        });

        html += `<th class="text-right">Actions</th></tr>`;
        this.dom.thead.innerHTML = html;

        // Re-bind select all (since we replaced HTML)
        const newSelectAll = document.getElementById('dm-select-all');
        if (newSelectAll) {
            newSelectAll.addEventListener('change', (e) => {
                const isChecked = e.target.checked;
                this.state.selected.clear();
                if (isChecked) {
                    this.state.filtered.forEach(row => this.state.selected.add(row._id));
                }
                this.renderTableRows();
                this.updateActionButtons();
            });
            this.dom.selectAllCb = newSelectAll;
        }
    },

    renderTableRows() {
        if (!this.dom.tbody) return;

        if (this.state.filtered.length === 0) {
            const colSpan = this.state.visibleColumns.length + 2;
            this.dom.tbody.innerHTML = `
                <tr>
                    <td colspan="${colSpan}" class="text-center text-gray-500 py-16">
                        <i class="fa-solid fa-folder-open text-5xl mb-4 text-gray-300 block"></i>
                        <h3>No records found</h3>
                        <p class="mt-2 text-sm">Upload data or adjust your search criteria.</p>
                    </td>
                </tr>`;
            return;
        }

        const startIdx = (this.state.page - 1) * this.state.perPage;
        const endIdx = startIdx + this.state.perPage;
        const pageData = this.state.filtered.slice(startIdx, endIdx);

        const cols = this.state.visibleColumns.length > 0 ? this.state.visibleColumns : this.state.headers.slice(0, 6);

        const html = pageData.map(row => {
            const isSelected = this.state.selected.has(row._id);

            let trHtml = `<tr data-id="${row._id}" class="${isSelected ? 'selected' : ''}">
                <td><input type="checkbox" class="form-checkbox row-select" data-id="${row._id}" ${isSelected ? 'checked' : ''}></td>`;

            cols.forEach(col => {
                let cellValue = row[col] === undefined || row[col] === null ? '' : String(row[col]);

                // Truncate long text
                if (cellValue.length > 50) {
                    cellValue = cellValue.substring(0, 47) + '...';
                }

                trHtml += `<td data-id="${row._id}" data-col="${col}" title="Double-click to edit">${cellValue}</td>`;
            });

            // Actions
            trHtml += `
                <td class="text-right">
                    <button class="btn btn-icon btn-sm" onclick="DataManager.deleteRow('${row._id}')" title="Delete Row">
                        <i class="fa-solid fa-trash text-danger"></i>
                    </button>
                    <button class="btn btn-icon btn-sm ml-1" onclick="DataManager.sendToForm('${row._id}')" title="Send to Form Helper">
                        <i class="fa-solid fa-wand-magic-sparkles text-primary"></i>
                    </button>
                </td>
            </tr>`;

            return trHtml;
        }).join('');

        this.dom.tbody.innerHTML = html;
    },

    updatePagination() {
        if (!this.dom.pagination) return;

        const total = this.state.filtered.length;

        if (total === 0) {
            this.dom.pagination.classList.add('hidden');
            return;
        }

        this.dom.pagination.classList.remove('hidden');

        const totalPages = Math.ceil(total / this.state.perPage);
        const startIdx = (this.state.page - 1) * this.state.perPage + 1;
        const endIdx = Math.min(startIdx + this.state.perPage - 1, total);

        if (this.dom.pageInfo) {
            this.dom.pageInfo.textContent = `Showing ${startIdx} to ${endIdx} of ${total} entries`;
        }

        if (this.dom.pageControls) {
            const hasPrev = this.state.page > 1;
            const hasNext = this.state.page < totalPages;

            this.dom.pageControls.innerHTML = `
                <button class="btn btn-icon btn-sm ${!hasPrev ? 'disabled' : ''}" onclick="DataManager.changePage(${this.state.page - 1})">
                    <i class="fa-solid fa-chevron-left"></i>
                </button>
                <span class="text-sm font-medium px-2 py-1 bg-gray-100 rounded">${this.state.page} / ${totalPages}</span>
                <button class="btn btn-icon btn-sm ${!hasNext ? 'disabled' : ''}" onclick="DataManager.changePage(${this.state.page + 1})">
                    <i class="fa-solid fa-chevron-right"></i>
                </button>
            `;
        }
    },

    updateActionButtons() {
        if (this.dom.exportBtn) {
            if (this.state.selected.size > 0) {
                this.dom.exportBtn.innerHTML = `<i class="fa-solid fa-file-export"></i> Export Selected (${this.state.selected.size})`;
                this.dom.exportBtn.classList.add('btn-primary');
                this.dom.exportBtn.classList.remove('btn-secondary');
            } else {
                this.dom.exportBtn.innerHTML = `<i class="fa-solid fa-file-export"></i> Export All`;
                this.dom.exportBtn.classList.add('btn-secondary');
                this.dom.exportBtn.classList.remove('btn-primary');
                this.dom.exportBtn.disabled = this.state.filtered.length === 0;
            }
        }
    },

    changePage(newPage) {
        const totalPages = Math.ceil(this.state.filtered.length / this.state.perPage);
        if (newPage >= 1 && newPage <= totalPages) {
            this.state.page = newPage;
            this.renderTableRows();
            this.updatePagination();
            // Scroll to top of table visually
            if (this.dom.tableContainer) this.dom.tableContainer.scrollTop = 0;
        }
    },

    deleteRow(id) {
        if (confirm('Are you sure you want to delete this record?')) {
            this.state.data = this.state.data.filter(r => r._id !== id);
            this.state.filtered = this.state.filtered.filter(r => r._id !== id);
            this.state.selected.delete(id);
            this.saveToStorage();
            this.renderTable();
            window.dispatchEvent(new CustomEvent('dataUpdated', { detail: { count: this.state.data.length } }));
            App.showToast('Record deleted');
        }
    },

    sendToForm(id) {
        // Switch to the form view first
        App.switchTab('form-helper');

        // Wait a slight delay for the tab to render, then fire the event
        setTimeout(() => {
            window.dispatchEvent(new CustomEvent('selectRowForForm', { detail: { id: id } }));
        }, 100);
    },

    // Public API for other modules
    getData() {
        return this.state.data;
    },

    getHeaders() {
        return this.state.headers;
    },

    getRowById(id) {
        return this.state.data.find(r => r._id === id);
    },

    saveToStorage() {
        // Using localStorage wrapper
        try {
            Utils.storage.set('dm_headers', this.state.headers);
            Utils.storage.set('dm_visible_cols', this.state.visibleColumns);
            // Limit stored data to prevent quota exceeded errors
            if (this.state.data.length <= 5000) {
                Utils.storage.set('dm_data', this.state.data);
            }
        } catch (e) {
            console.warn('Storage quota exceeded');
        }
    },

    loadFromStorage() {
        const savedHeaders = Utils.storage.get('dm_headers');
        const savedData = Utils.storage.get('dm_data');
        const savedVisibleCols = Utils.storage.get('dm_visible_cols');

        if (savedHeaders && savedData) {
            this.state.headers = savedHeaders;
            this.state.data = savedData;
            this.state.filtered = [...savedData];

            if (savedVisibleCols && savedVisibleCols.length > 0) {
                this.state.visibleColumns = savedVisibleCols;
            } else {
                this.state.visibleColumns = this.state.headers.slice(0, 6);
            }

            // Re-render table if we are on that tab currently
            if (App.currentTab === 'data-management') {
                this.renderTable();
            }
            // Trigger update so FormHelper knows we have data
            window.dispatchEvent(new CustomEvent('dataUpdated', { detail: { count: this.state.data.length } }));
        }
    }
};

// Expose DataManager to global scope (since Form Helper needs it)
window.DataManager = DataManager;

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    DataManager.init();
});
