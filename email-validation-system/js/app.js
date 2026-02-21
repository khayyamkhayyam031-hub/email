/**
 * app.js
 * Main UI Controller
 */

const App = {
    currentTab: 'email-validation',

    init() {
        this.bindEvents();
        // Trigger initial tab
        this.switchTab(this.currentTab);

        // Initialize other modules
        if (typeof Validator !== 'undefined') Validator.init();
    },

    bindEvents() {
        // Tab Navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                const target = item.getAttribute('data-target');
                if (target) this.switchTab(target);
            });
        });

        // Sub-tabs (Input methods in Email Validation)
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const group = btn.parentElement;
                const tabId = btn.getAttribute('data-tab');

                // Update active button
                group.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                // Update panels
                const panelsContainer = group.parentElement;
                panelsContainer.querySelectorAll('.panel').forEach(p => p.classList.add('hidden'));
                const targetPanel = document.getElementById(`${tabId}-panel`);
                if (targetPanel) {
                    targetPanel.classList.remove('hidden');
                }
            });
        });

        // Close Modal events
        document.querySelectorAll('.btn-close, .modal-close-btn, #modal-cancel-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const modal = btn.closest('.modal');
                if (modal) this.closeModal(modal.id);
            });
        });

        // Click outside modal to close
        document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
            backdrop.addEventListener('click', () => {
                const modal = backdrop.closest('.modal');
                if (modal) this.closeModal(modal.id);
            });
        });
    },

    switchTab(tabId) {
        if (!tabId) return;

        // Update nav UI
        document.querySelectorAll('.nav-item').forEach(item => {
            if (item.getAttribute('data-target') === tabId) {
                item.classList.add('active');
            } else {
                item.classList.remove('active');
            }
        });

        // Hide all contents, show target
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.add('hidden');
        });

        const targetElement = document.getElementById(tabId);
        if (targetElement) {
            targetElement.classList.remove('hidden');
        }

        this.currentTab = tabId;

        // Dispatch event for tab change so modules can react
        window.dispatchEvent(new CustomEvent('tabChanged', { detail: { tab: tabId } }));
    },

    showToast(message, type = 'success', title = '') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;

        // Set icon based on type
        let iconClass = 'fa-circle-check';
        if (type === 'error') iconClass = 'fa-circle-xmark';
        if (type === 'warning') iconClass = 'fa-triangle-exclamation';

        const defaultTitles = {
            'success': 'Success',
            'error': 'Error',
            'warning': 'Warning'
        };

        const finalTitle = title || defaultTitles[type] || 'Notification';

        toast.innerHTML = `
            <i class="fa-solid ${iconClass} toast-icon"></i>
            <div class="toast-content">
                <h4 class="toast-title">${finalTitle}</h4>
                <p class="toast-message">${message}</p>
            </div>
            <button class="toast-close"><i class="fa-solid fa-xmark"></i></button>
        `;

        container.appendChild(toast);

        // Add class to trigger animation slightly after appending
        // Use requestAnimationFrame for better paint timing
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                toast.classList.add('show');
            });
        });

        // Setup removal
        const removeToast = () => {
            toast.classList.remove('show');
            setTimeout(() => {
                if (toast.parentNode) toast.parentNode.removeChild(toast);
            }, 300); // match css transition time
        };

        toast.querySelector('.toast-close').addEventListener('click', removeToast);

        // Auto remove after 5 seconds
        setTimeout(removeToast, 5000);
    },

    openModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.remove('hidden');
            // Trigger animation after removing display:none
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    modal.classList.add('show');
                });
            });
            document.body.style.overflow = 'hidden'; // Prevent background scrolling
        }
    },

    closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.remove('show');
            setTimeout(() => {
                modal.classList.add('hidden');
                document.body.style.overflow = '';
            }, 200); // match transition duration
        }
    }
};

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    App.init();
});
