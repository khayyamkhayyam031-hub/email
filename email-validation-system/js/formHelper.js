/**
 * formHelper.js
 * Form Automation & Mapping Module
 */

const FormHelper = {
    state: {
        mapping: {}, // { formFieldId: dataColumnName }
        activeRecord: null,
        dataLength: 0
    },

    init() {
        this.cacheDOM();
        this.bindEvents();
        this.loadMapping();

        // Listeners for cross-module communication
        window.addEventListener('tabChanged', (e) => {
            if (e.detail.tab === 'form-helper') {
                this.refreshDataList();
            }
        });

        window.addEventListener('dataUpdated', (e) => {
            this.state.dataLength = e.detail.count;
            if (App.currentTab === 'form-helper') {
                this.refreshDataList();
            }
        });

        window.addEventListener('selectRowForForm', (e) => {
            this.selectRecord(e.detail.id);
        });

        // Auto-save form draft periodically
        setInterval(this.saveFormDraft.bind(this), 3000);
        this.loadFormDraft();
    },

    cacheDOM() {
        this.dom = {
            searchBox: document.getElementById('fh-search'),
            dataList: document.getElementById('fh-data-list'),
            totalRecords: document.getElementById('fh-total-records'),

            mappingBtn: document.getElementById('fh-mapping-btn'),
            autofillBtn: document.getElementById('fh-autofill-btn'),

            form: document.getElementById('auto-form'),
            clearFormBtn: document.getElementById('form-clear-btn'),
            saveStatus: document.getElementById('fh-save-status'),

            // Modal elements
            modalList: document.getElementById('mapping-list'),
            saveMappingBtn: document.getElementById('save-mapping-btn')
        };
    },

    bindEvents() {
        if (this.dom.mappingBtn) {
            this.dom.mappingBtn.addEventListener('click', this.openMappingModal.bind(this));
        }

        if (this.dom.autofillBtn) {
            this.dom.autofillBtn.addEventListener('click', this.autoFillForm.bind(this));
        }

        if (this.dom.clearFormBtn) {
            this.dom.clearFormBtn.addEventListener('click', () => {
                if (confirm('Are you sure you want to clear the form?')) {
                    this.dom.form.reset();
                    Utils.storage.remove('form_draft');
                    this.updateSaveStatus('Cleared', 'secondary');
                }
            });
        }

        if (this.dom.searchBox) {
            this.dom.searchBox.addEventListener('input', Utils.debounce(() => {
                this.refreshDataList(this.dom.searchBox.value);
            }, 300));
        }

        if (this.dom.dataList) {
            this.dom.dataList.addEventListener('click', (e) => {
                const item = e.target.closest('.data-list-item');
                if (item && item.dataset.id && !item.classList.contains('empty')) {
                    this.selectRecord(item.dataset.id);
                }
            });
        }

        if (this.dom.saveMappingBtn) {
            this.dom.saveMappingBtn.addEventListener('click', this.saveMapping.bind(this));
        }

        // Form submission mocking
        if (this.dom.form) {
            this.dom.form.addEventListener('submit', (e) => {
                e.preventDefault();
                const btn = document.getElementById('form-submit-btn');
                const originalText = btn.innerHTML;

                btn.disabled = true;
                btn.innerHTML = '<i class="fa-solid fa-spinner spin mr-2"></i> Submitting...';

                // Simulate API call
                setTimeout(() => {
                    App.showToast('Application submitted successfully!', 'success');
                    this.dom.form.reset();
                    Utils.storage.remove('form_draft');
                    this.updateSaveStatus('Unsaved', 'warning');

                    if (this.state.activeRecord) {
                        // Mark as submitted in data manager
                        const dm = window.DataManager;
                        if (dm) {
                            const row = dm.getRowById(this.state.activeRecord._id);
                            if (row) {
                                row.Status = 'Submitted';
                                dm.saveToStorage();
                            }
                        }
                    }

                    btn.innerHTML = originalText;
                    btn.disabled = false;
                }, 1500);
            });

            // Track form changes for auto-save status
            this.dom.form.addEventListener('input', () => {
                this.updateSaveStatus('Editing...', 'warning');
            });
        }
    },

    refreshDataList(searchTerm = '') {
        const dm = window.DataManager;
        if (!dm) return;

        let data = dm.getData();
        if (this.dom.totalRecords) this.dom.totalRecords.textContent = `${data.length} records`;

        if (data.length === 0) {
            this.dom.dataList.innerHTML = `
                <li class="data-list-item empty text-center text-gray-400 flex flex-col align-center justify-center p-8">
                    <i class="fa-solid fa-folder-open text-3xl mb-3 text-gray-300"></i>
                    <span>No data available.<br>Go to Data Management to load.</span>
                </li>`;
            return;
        }

        if (searchTerm) {
            const lowerTerm = searchTerm.toLowerCase();
            data = data.filter(row =>
                Object.values(row).some(val => val && String(val).toLowerCase().includes(lowerTerm))
            );
        }

        // Just show top 100 for performance
        const displayData = data.slice(0, 100);

        // Find best columns to display (Name, Email usually)
        const headers = dm.getHeaders();
        const nameCol = headers.find(h => h.toLowerCase().includes('name')) || headers[0];
        const subCol = headers.find(h => h.toLowerCase().includes('email')) || headers[1] || '';

        this.dom.dataList.innerHTML = displayData.map(row => {
            const title = row[nameCol] || 'Unknown';
            const subtitle = subCol ? (row[subCol] || '') : '';
            const isActive = this.state.activeRecord && this.state.activeRecord._id === row._id;

            return `
                <li class="data-list-item ${isActive ? 'selected' : ''}" data-id="${row._id}">
                    <h4>${title}</h4>
                    <p>${subtitle}</p>
                </li>
            `;
        }).join('');
    },

    selectRecord(id) {
        const dm = window.DataManager;
        if (!dm) return;

        const record = dm.getRowById(id);
        if (record) {
            this.state.activeRecord = record;

            // Highlight in UI
            document.querySelectorAll('.data-list-item').forEach(item => {
                item.classList.toggle('selected', item.dataset.id === id);
            });

            // Extract the descriptive name logically
            const headers = dm.getHeaders();
            const nameCol = headers.find(h => h.toLowerCase().includes('name')) || headers[0];
            const displayTitle = record[nameCol] || 'record';

            App.showToast(`Selected ${displayTitle} for auto-fill`);
        }
    },

    openMappingModal() {
        const dm = window.DataManager;
        if (!dm || dm.getHeaders().length === 0) {
            App.showToast('Please import data first to map columns', 'warning');
            return;
        }

        const headers = dm.getHeaders();
        const formInputs = Array.from(this.dom.form.querySelectorAll('input[id], select[id], textarea[id]'))
            .filter(el => el.type !== 'checkbox' && el.type !== 'radio' && el.type !== 'submit');

        let html = '';

        formInputs.forEach(input => {
            const labelEl = document.querySelector(`label[for="${input.id}"]`);
            const labelText = labelEl ? labelEl.textContent.replace('*', '').trim() : input.id;
            const currentMapped = this.state.mapping[input.id] || '';

            let optionsHtml = `<option value="">-- Don't Map --</option>`;
            headers.forEach(h => {
                const selected = h === currentMapped ? 'selected' : '';
                optionsHtml += `<option value="${h}" ${selected}>${h}</option>`;
            });

            html += `
                <div class="flex justify-between align-center p-3 bg-white border border-gray-200 rounded-md shadow-sm">
                    <div class="flex-1 font-medium text-sm text-gray-700">${labelText}</div>
                    <div class="flex align-center text-gray-400 px-3"><i class="fa-solid fa-arrow-right-long"></i></div>
                    <div class="flex-1">
                        <select class="form-select form-select-sm mapping-select border-gray-300" data-field-id="${input.id}">
                            ${optionsHtml}
                        </select>
                    </div>
                </div>
            `;
        });

        this.dom.modalList.innerHTML = html;

        // Auto-guess mapping if completely empty
        if (Object.keys(this.state.mapping).length === 0) {
            this.autoGuessMapping();
        }

        App.openModal('mapping-modal');
    },

    autoGuessMapping() {
        const selects = this.dom.modalList.querySelectorAll('.mapping-select');
        selects.forEach(select => {
            const fieldId = select.dataset.fieldId.toLowerCase();
            const options = Array.from(select.options);

            // Match exactly or via heuristics
            let match = options.find(opt => {
                if (!opt.value) return false;
                const val = opt.value.toLowerCase();
                return fieldId.includes(val) || val.includes(fieldId.replace('form-', ''));
            });

            if (!match) {
                if (fieldId.includes('fname') || fieldId.includes('first')) {
                    match = options.find(o => o.value.toLowerCase().includes('first'));
                } else if (fieldId.includes('lname') || fieldId.includes('last')) {
                    match = options.find(o => o.value.toLowerCase().includes('last'));
                } else if (fieldId.includes('zip')) {
                    match = options.find(o => o.value.toLowerCase().includes('zip') || o.value.toLowerCase().includes('postal'));
                } else if (fieldId.includes('ssn') || fieldId.includes('social')) {
                    match = options.find(o => o.value.toLowerCase().includes('ssn') || o.value.toLowerCase().includes('social'));
                } else if (fieldId.includes('program')) {
                    match = options.find(o => o.value.toLowerCase().includes('program'));
                }
            }

            if (match) {
                select.value = match.value;
            }
        });
    },

    saveMapping() {
        const selects = this.dom.modalList.querySelectorAll('.mapping-select');
        const newMapping = {};

        selects.forEach(select => {
            if (select.value) {
                newMapping[select.dataset.fieldId] = select.value;
            }
        });

        this.state.mapping = newMapping;
        Utils.storage.set('fh_mapping', newMapping);

        App.closeModal('mapping-modal');
        App.showToast('Column mapping saved successfully!', 'success');
    },

    loadMapping() {
        const saved = Utils.storage.get('fh_mapping');
        if (saved) {
            this.state.mapping = saved;
        }
    },

    autoFillForm() {
        if (!this.state.activeRecord) {
            App.showToast('Please select a record from the list first', 'warning');
            return;
        }

        if (Object.keys(this.state.mapping).length === 0) {
            App.showToast('Please configure column mapping first', 'warning');
            this.openMappingModal();
            return;
        }

        const record = this.state.activeRecord;
        let filledCount = 0;

        Object.entries(this.state.mapping).forEach(([fieldId, colName]) => {
            const input = document.getElementById(fieldId);
            const value = record[colName];

            if (input && value !== undefined && value !== null && value !== '') {
                if (input.tagName === 'SELECT') {
                    // Exact match
                    let found = Array.from(input.options).some(opt => opt.value === value || opt.text === value);
                    if (found) {
                        input.value = value;
                    } else {
                        // Partial/case-insensitive match
                        const valLower = String(value).toLowerCase();
                        const match = Array.from(input.options).find(opt =>
                            opt.value.toLowerCase() === valLower ||
                            opt.text.toLowerCase().includes(valLower)
                        );
                        if (match) input.value = match.value;
                    }
                } else {
                    input.value = value;
                }

                // Add visual flash effect
                input.classList.add('bg-blue-50', 'transition-colors');
                setTimeout(() => input.classList.remove('bg-blue-50'), 800);

                filledCount++;
            }
        });

        if (filledCount > 0) {
            App.showToast(`Auto-filled ${filledCount} fields`, 'success');
            this.saveFormDraft(true); // Force save
        } else {
            App.showToast('No mapped data found for this record', 'warning');
        }
    },

    saveFormDraft(force = false) {
        if (!this.dom.form) return;

        const draft = {};
        let hasData = false;

        this.dom.form.querySelectorAll('input[id], select[id], textarea[id]').forEach(el => {
            if (el.type !== 'submit' && el.type !== 'button') {
                if (el.type === 'checkbox') {
                    draft[el.id] = el.checked;
                    if (el.checked) hasData = true;
                } else if (el.value) {
                    draft[el.id] = el.value;
                    hasData = true;
                }
            }
        });

        if (hasData || force) {
            const currentDraftJson = JSON.stringify(draft);
            if (this._lastSavedDraft !== currentDraftJson) {
                Utils.storage.set('form_draft', draft);
                this._lastSavedDraft = currentDraftJson;
                this.updateSaveStatus('Saved', 'success');

                setTimeout(() => {
                    if (this.dom.saveStatus.textContent.includes('Saved')) {
                        this.updateSaveStatus('Saved All', 'secondary');
                    }
                }, 2000);
            }
        }
    },

    loadFormDraft() {
        if (!this.dom.form) return;

        const draft = Utils.storage.get('form_draft');
        if (draft && Object.keys(draft).length > 0) {
            Object.entries(draft).forEach(([id, value]) => {
                const el = document.getElementById(id);
                if (el) {
                    if (el.type === 'checkbox') {
                        el.checked = value;
                    } else {
                        el.value = value;
                    }
                }
            });
            this.updateSaveStatus('Restored Draft', 'success');
            this._lastSavedDraft = JSON.stringify(draft);
            setTimeout(() => this.updateSaveStatus('Saved All', 'secondary'), 3000);
        }
    },

    updateSaveStatus(text, type = 'warning') {
        if (!this.dom.saveStatus) return;

        this.dom.saveStatus.className = `badge badge-${type}`;

        let icon = '';
        if (type === 'success') icon = '<i class="fa-solid fa-check mr-1"></i> ';
        if (type === 'warning') icon = '<i class="fa-solid fa-pen mr-1"></i> ';
        if (type === 'secondary') icon = '<i class="fa-solid fa-cloud mr-1"></i> ';
        if (text === 'Unsaved') icon = '<i class="fa-solid fa-cloud-arrow-down mr-1"></i> ';

        this.dom.saveStatus.innerHTML = `${icon}${text}`;
    }
};

document.addEventListener('DOMContentLoaded', () => {
    FormHelper.init();
});
