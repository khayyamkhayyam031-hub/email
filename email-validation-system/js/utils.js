/**
 * utils.js
 * Common utility functions for the application
 */

const Utils = {
    // Generate a unique ID
    generateId: () => {
        return Math.random().toString(36).substring(2) + Date.now().toString(36);
    },

    // Debounce function
    debounce: (func, wait) => {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },

    // Format date string
    formatDate: (dateString) => {
        if (!dateString) return '';
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return dateString;
        
        return new Intl.DateTimeFormat('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        }).format(date);
    },

    // Simple CSV Parser
    // Handles basic quoting, but not complex embedded newlines
    parseCSV: (csvText) => {
        const lines = csvText.split(/\r?\n/);
        if (lines.length === 0) return { headers: [], data: [] };

        // Parse headers
        const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
        
        // Parse data
        const data = [];
        for (let i = 1; i < lines.length; i++) {
            if (!lines[i].trim()) continue;
            
            // Check if line contains quotes, if not use simple split
            if (!lines[i].includes('"') && !lines[i].includes("'")) {
                const parts = lines[i].split(',');
                const rowObj = {};
                headers.forEach((header, index) => {
                    rowObj[header] = parts[index] ? parts[index].trim() : '';
                });
                rowObj._id = Utils.generateId();
                data.push(rowObj);
                continue;
            }

            // Fallback for quoted values (simplified)
            const parts = lines[i].split(',');
            const rowObj = {};
            let isInsideQuote = false;
            let currentStr = '';
            let colIndex = 0;

            for (let j = 0; j < parts.length; j++) {
                const part = parts[j];
                
                if (isInsideQuote) {
                    currentStr += ',' + part;
                    if (part.endsWith('"')) {
                        isInsideQuote = false;
                        rowObj[headers[colIndex] || `Column_${colIndex}`] = currentStr.replace(/^"|"$/g, '').trim();
                        currentStr = '';
                        colIndex++;
                    }
                } else if (part.startsWith('"') && !part.endsWith('"')) {
                    isInsideQuote = true;
                    currentStr = part;
                } else {
                    rowObj[headers[colIndex] || `Column_${colIndex}`] = part.replace(/^"|"$/g, '').trim();
                    colIndex++;
                }
            }

            // Ensure ID exists
            rowObj._id = Utils.generateId();
            data.push(rowObj);
        }

        return { headers, data };
    },

    // Export data to CSV
    exportCSV: (data, filename) => {
        if (!data || !data.length) return;

        // Get all unique headers (exclude internal _id)
        const headers = Array.from(new Set(data.flatMap(obj => Object.keys(obj).filter(k => k !== '_id'))));
        
        let csvContent = headers.join(',') + '\n';
        
        data.forEach(row => {
            const rowStr = headers.map(header => {
                let cell = row[header] === null || row[header] === undefined ? '' : String(row[header]);
                // Quote if contains comma or newline
                if (cell.includes(',') || cell.includes('\n') || cell.includes('"')) {
                    cell = `"${cell.replace(/"/g, '""')}"`;
                }
                return cell;
            }).join(',');
            csvContent += rowStr + '\n';
        });

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', filename || 'export.csv');
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    },

    // LocalStorage wrapper
    storage: {
        set: (key, value) => {
            try {
                localStorage.setItem(key, JSON.stringify(value));
            } catch (e) {
                console.error('Error saving to localStorage', e);
            }
        },
        get: (key, defaultValue = null) => {
            try {
                const item = localStorage.getItem(key);
                return item ? JSON.parse(item) : defaultValue;
            } catch (e) {
                console.error('Error reading from localStorage', e);
                return defaultValue;
            }
        },
        remove: (key) => {
            localStorage.removeItem(key);
        }
    }
};
