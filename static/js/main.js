/**
 * Python Learning Studio - Main JavaScript
 * Handles interactive functionality and API communications
 */

class PythonLearningStudio {
    constructor() {
        this.apiBase = '/api/v1/';
        this.codeEditors = new Map();
        this.notifications = [];
        this.init();
    }

    init() {
        this.setupCSRF();
        this.setupEventListeners();
        this.loadNotifications();
        this.initializeCodeEditors();
    }

    // CSRF Token Setup
    setupCSRF() {
        const csrfToken = document.querySelector('[name=csrfmiddlewaretoken]')?.value;
        if (csrfToken) {
            this.csrfToken = csrfToken;
        }
    }

    // Event Listeners
    setupEventListeners() {
        // Code execution buttons
        document.addEventListener('click', (e) => {
            if (e.target.matches('.run-code-btn')) {
                this.executeCode(e.target);
            }
            if (e.target.matches('.get-hint-btn')) {
                this.getHint(e.target);
            }
            if (e.target.matches('.ai-help-btn')) {
                this.getAIHelp(e.target);
            }
        });

        // Search functionality
        const searchForm = document.querySelector('form[role="search"]');
        if (searchForm) {
            searchForm.addEventListener('submit', this.handleSearch.bind(this));
        }

        // Forum interactions
        document.addEventListener('click', (e) => {
            if (e.target.matches('.post-action-btn[onclick*="toggleLike"]')) {
                e.preventDefault();
                const postId = e.target.getAttribute('onclick').match(/\d+/)[0];
                this.toggleLike(postId);
            }
            if (e.target.matches('.post-action-btn[onclick*="sharePost"]')) {
                e.preventDefault();
                const postId = e.target.getAttribute('onclick').match(/\d+/)[0];
                this.sharePost(postId);
            }
        });

        // Auto-save code
        document.addEventListener('input', (e) => {
            if (e.target.matches('.code-editor textarea')) {
                this.autoSaveCode(e.target);
            }
        });

        // Modal events
        document.addEventListener('show.bs.modal', this.handleModalShow.bind(this));
    }

    // Code Editor Management
    initializeCodeEditors() {
        document.querySelectorAll('.code-editor').forEach(element => {
            this.createCodeEditor(element);
        });
    }

    createCodeEditor(element) {
        const language = element.dataset.language || 'python';
        const readonly = element.dataset.readonly === 'true';
        
        const editor = CodeMirror.fromTextArea(element, {
            mode: language,
            theme: 'monokai',
            lineNumbers: true,
            autoCloseBrackets: true,
            matchBrackets: true,
            indentUnit: 4,
            indentWithTabs: false,
            readOnly: readonly,
            extraKeys: {
                'Ctrl-Space': 'autocomplete',
                'Ctrl-Enter': () => this.executeCurrentCode(element),
                'F11': (cm) => {
                    cm.setOption('fullScreen', !cm.getOption('fullScreen'));
                },
                'Esc': (cm) => {
                    if (cm.getOption('fullScreen')) cm.setOption('fullScreen', false);
                }
            }
        });

        this.codeEditors.set(element.id || element.name, editor);
        return editor;
    }

    getCodeEditor(id) {
        return this.codeEditors.get(id);
    }

    // Code Execution
    async executeCode(button) {
        const editorId = button.dataset.editor;
        const editor = this.getCodeEditor(editorId);
        if (!editor) return;

        const code = editor.getValue();
        const language = button.dataset.language || 'python';
        const outputElement = document.querySelector(button.dataset.output);

        button.disabled = true;
        button.innerHTML = '<i class="bi bi-hourglass-split"></i> Running...';
        
        try {
            const response = await this.apiCall('code-execution/', {
                method: 'POST',
                body: JSON.stringify({
                    code: code,
                    language: language,
                    timeout: 10
                })
            });

            this.displayCodeOutput(outputElement, response, 'execution');
        } catch (error) {
            this.displayCodeOutput(outputElement, {
                success: false,
                error: error.message,
                output: ''
            }, 'execution');
        } finally {
            button.disabled = false;
            button.innerHTML = '<i class="bi bi-play-fill"></i> Run Code';
        }
    }

    displayCodeOutput(element, result, type) {
        if (!element) return;

        let outputHtml = '';
        
        if (type === 'execution') {
            if (result.success) {
                outputHtml = `
                    <div class="code-output success">
                        <div class="d-flex justify-content-between align-items-center mb-2">
                            <span class="text-success"><i class="bi bi-check-circle"></i> Execution Successful</span>
                            <small>Time: ${(result.execution_time * 1000).toFixed(2)}ms</small>
                        </div>
                        <pre>${result.output || 'No output'}</pre>
                    </div>
                `;
            } else {
                outputHtml = `
                    <div class="code-output error">
                        <div class="text-danger mb-2"><i class="bi bi-x-circle"></i> Execution Error</div>
                        <pre>${result.error}</pre>
                    </div>
                `;
            }
        }

        element.innerHTML = outputHtml;
    }

    // AI Assistance
    async getHint(button) {
        const exerciseId = button.dataset.exercise;
        const editorId = button.dataset.editor;
        const editor = this.getCodeEditor(editorId);

        button.disabled = true;
        button.innerHTML = '<i class="bi bi-hourglass-split"></i> Getting hint...';

        try {
            const response = await this.apiCall('ai-assistance/', {
                method: 'POST',
                body: JSON.stringify({
                    assistance_type: 'hint_generation',
                    content: editor ? editor.getValue() : '',
                    context: `Exercise ID: ${exerciseId}`
                })
            });

            this.showHintModal(response.response);
        } catch (error) {
            this.showAlert('Error getting hint: ' + error.message, 'danger');
        } finally {
            button.disabled = false;
            button.innerHTML = '<i class="bi bi-lightbulb"></i> Get Hint';
        }
    }

    async getAIHelp(button) {
        const type = button.dataset.type || 'code_explanation';
        const content = button.dataset.content || '';
        
        try {
            const response = await this.apiCall('ai-assistance/', {
                method: 'POST',
                body: JSON.stringify({
                    assistance_type: type,
                    content: content
                })
            });

            this.showAIResponse(response.response);
        } catch (error) {
            this.showAlert('AI assistance unavailable: ' + error.message, 'warning');
        }
    }

    // UI Helpers
    showHintModal(hint) {
        const modal = document.getElementById('hintModal') || this.createHintModal();
        modal.querySelector('.modal-body').innerHTML = `
            <div class="alert alert-info">
                <i class="bi bi-lightbulb me-2"></i>
                ${hint}
            </div>
        `;
        new bootstrap.Modal(modal).show();
    }

    showAIResponse(response) {
        const modal = document.getElementById('aiResponseModal') || this.createAIResponseModal();
        modal.querySelector('.modal-body').innerHTML = `
            <div class="ai-message">
                <div class="ai-avatar">
                    <i class="bi bi-robot"></i>
                </div>
                <div class="message-content">
                    ${response}
                </div>
            </div>
        `;
        new bootstrap.Modal(modal).show();
    }

    createHintModal() {
        const modal = document.createElement('div');
        modal.className = 'modal fade';
        modal.id = 'hintModal';
        modal.innerHTML = `
            <div class="modal-dialog">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title"><i class="bi bi-lightbulb me-2"></i>Hint</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body"></div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    createAIResponseModal() {
        const modal = document.createElement('div');
        modal.className = 'modal fade';
        modal.id = 'aiResponseModal';
        modal.innerHTML = `
            <div class="modal-dialog modal-lg">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title"><i class="bi bi-robot me-2"></i>AI Assistant</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body"></div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    showAlert(message, type = 'info') {
        const alert = document.createElement('div');
        alert.className = `alert alert-${type} alert-dismissible fade show`;
        alert.innerHTML = `
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        `;
        
        const container = document.querySelector('.container-fluid') || document.body;
        container.insertBefore(alert, container.firstChild);
        
        setTimeout(() => {
            if (alert.parentNode) {
                alert.remove();
            }
        }, 5000);
    }

    // Notifications
    async loadNotifications() {
        try {
            const notifications = await this.apiCall('notifications/');
            this.updateNotificationUI(notifications);
        } catch (error) {
            console.warn('Could not load notifications:', error);
        }
    }

    updateNotificationUI(notifications) {
        const unreadCount = notifications.filter(n => !n.is_read).length;
        const countElement = document.getElementById('notification-count');
        if (countElement) {
            countElement.textContent = unreadCount || '';
            countElement.style.display = unreadCount ? 'block' : 'none';
        }
    }

    // Search
    handleSearch(event) {
        event.preventDefault();
        const query = event.target.querySelector('input[type="search"]').value;
        this.performSearch(query);
    }

    async performSearch(query) {
        try {
            const results = await this.apiCall(`courses/?search=${encodeURIComponent(query)}`);
            this.displaySearchResults(results);
        } catch (error) {
            this.showAlert('Search failed: ' + error.message, 'danger');
        }
    }

    // Auto-save
    autoSaveCode(textarea) {
        const key = `code_draft_${textarea.name || textarea.id}`;
        localStorage.setItem(key, textarea.value);
    }

    loadCodeDraft(textareaId) {
        const key = `code_draft_${textareaId}`;
        return localStorage.getItem(key) || '';
    }

    // API Helper
    async apiCall(endpoint, options = {}) {
        const url = this.apiBase + endpoint;
        const defaultOptions = {
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': this.csrfToken
            }
        };

        const response = await fetch(url, { ...defaultOptions, ...options });
        
        if (!response.ok) {
            throw new Error(`API call failed: ${response.status} ${response.statusText}`);
        }

        return response.json();
    }

    // Modal Handlers
    handleModalShow(event) {
        const modal = event.target;
        const modalType = modal.dataset.modalType;
        
        if (modalType === 'code-editor') {
            this.initializeModalCodeEditor(modal);
        }
    }

    initializeModalCodeEditor(modal) {
        const textarea = modal.querySelector('.code-editor');
        if (textarea && !this.getCodeEditor(textarea.id)) {
            this.createCodeEditor(textarea);
        }
    }

    // Forum interaction methods
    async toggleLike(postId) {
        try {
            const response = await fetch(`${this.apiBase}posts/${postId}/like/`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': this.csrfToken
                }
            });

            if (response.ok) {
                const result = await response.json();
                this.updateLikeButton(postId, result.liked, result.count);
            } else {
                console.error('Failed to toggle like');
            }
        } catch (error) {
            console.error('Error toggling like:', error);
        }
    }

    updateLikeButton(postId, liked, count) {
        const likeBtn = document.querySelector(`[onclick*="${postId}"][onclick*="toggleLike"]`);
        if (likeBtn) {
            const icon = likeBtn.querySelector('i');
            if (liked) {
                icon.classList.remove('bi-heart');
                icon.classList.add('bi-heart-fill');
                likeBtn.classList.add('text-danger');
            } else {
                icon.classList.remove('bi-heart-fill');
                icon.classList.add('bi-heart');
                likeBtn.classList.remove('text-danger');
            }
            
            // Update count if displayed
            const countSpan = likeBtn.querySelector('.like-count');
            if (countSpan) {
                countSpan.textContent = count;
            }
        }
    }

    sharePost(postId) {
        const postElement = document.querySelector(`#post-${postId}`);
        if (postElement) {
            const postUrl = `${window.location.origin}${window.location.pathname}#post-${postId}`;
            
            if (navigator.share) {
                // Use Web Share API if available
                navigator.share({
                    title: document.title,
                    url: postUrl
                }).catch(console.error);
            } else {
                // Fallback: copy to clipboard
                navigator.clipboard.writeText(postUrl).then(() => {
                    this.showNotification('Link copied to clipboard!', 'success');
                }).catch(err => {
                    console.error('Failed to copy link:', err);
                    this.showNotification('Failed to copy link', 'error');
                });
            }
        }
    }

    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `alert alert-${type} alert-dismissible fade show position-fixed`;
        notification.style.cssText = 'top: 20px; right: 20px; z-index: 9999; min-width: 250px;';
        notification.innerHTML = `
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        `;
        
        document.body.appendChild(notification);
        
        // Auto-remove after 3 seconds
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => notification.remove(), 150);
        }, 3000);
    }
}

// Forum formatting tools for quick reply
function insertText(openTag, closeTag = '') {
    const textarea = document.querySelector('.reply-textarea');
    if (!textarea) return;
    
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = textarea.value.substring(start, end);
    const newText = openTag + selectedText + closeTag;
    
    textarea.value = textarea.value.substring(0, start) + newText + textarea.value.substring(end);
    
    // Set cursor position
    const newCursorPos = start + openTag.length + selectedText.length + closeTag.length;
    textarea.setSelectionRange(newCursorPos, newCursorPos);
    textarea.focus();
}

// Initialize the application
const app = new PythonLearningStudio();

// Expose app globally for debugging
window.PLS = app;