/*
 * A blog post (templates/blog/blog_page.html): the copy buttons on code
 * blocks and the "Copy Link" button. A file, not inline script, because the
 * production Content Security Policy runs none (see site-shell.js).
 * Tooltips are started by site-shell.js.
 */
(function () {
    'use strict';

    function flash(button, doneHtml, restoreHtml) {
        button.innerHTML = doneHtml;
        setTimeout(function () {
            button.innerHTML = restoreHtml;
        }, 2000);
    }

    function init() {
        document.querySelectorAll('.copy-code-btn').forEach(function (button) {
            button.addEventListener('click', function () {
                const code = button.closest('.code-block-container').querySelector('code');
                navigator.clipboard.writeText(code.textContent).then(function () {
                    flash(button, '<i class="bi bi-check"></i>', '<i class="bi bi-clipboard"></i>');
                });
            });
        });

        const copyUrl = document.querySelector('.copy-url-btn');
        if (copyUrl) {
            copyUrl.addEventListener('click', function () {
                navigator.clipboard.writeText(window.location.href).then(function () {
                    flash(
                        copyUrl,
                        '<i class="bi bi-check me-1"></i>Copied!',
                        '<i class="bi bi-link me-1"></i>Copy Link'
                    );
                });
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
