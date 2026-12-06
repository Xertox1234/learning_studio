/*
 * The allauth login and signup pages: show/hide password buttons and the
 * signup password checklist. A file, not inline script, because the
 * production Content Security Policy runs none (see site-shell.js).
 *
 * A button with data-password-toggle="<input id>" shows and hides that input.
 * An input with data-password-strength ticks the #length-req, #uppercase-req
 * and #number-req items as the password is typed.
 */
(function () {
    'use strict';

    function setTicked(itemId, ticked) {
        const icon = document.querySelector('#' + itemId + ' i');
        if (icon) {
            icon.className = ticked
                ? 'bi bi-check-circle text-success me-2'
                : 'bi bi-circle text-muted me-2';
        }
    }

    function init() {
        document.querySelectorAll('[data-password-toggle]').forEach(function (button) {
            const input = document.getElementById(button.dataset.passwordToggle);
            const icon = button.querySelector('i');
            if (!input) return;
            button.addEventListener('click', function () {
                const show = input.getAttribute('type') === 'password';
                input.setAttribute('type', show ? 'text' : 'password');
                button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
                if (icon) icon.className = show ? 'bi bi-eye-slash' : 'bi bi-eye';
            });
        });

        const password = document.querySelector('[data-password-strength]');
        if (password) {
            password.addEventListener('input', function () {
                const value = password.value;
                setTicked('length-req', value.length >= 8);
                setTicked('uppercase-req', /[a-z]/.test(value) && /[A-Z]/.test(value));
                setTicked('number-req', /\d/.test(value));
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
