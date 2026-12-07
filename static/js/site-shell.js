/*
 * Behaviour shared by every page built on templates/base/base.html: the
 * Wagtail home and blog pages and the allauth account pages.
 *
 * It lives in a file, not in the templates, because the production Content
 * Security Policy runs no inline script and no on* attribute
 * (learning_community/settings/content_security_policy.py). Templates hand
 * values over in data-* attributes instead.
 */
(function () {
    'use strict';

    function applyTheme(light) {
        const darkCSS = document.getElementById('bootstrap-css');
        const lightCSS = document.getElementById('bootstrap-light-css');
        const themeIcon = document.getElementById('theme-icon');
        if (darkCSS) darkCSS.disabled = light;
        if (lightCSS) lightCSS.disabled = !light;
        if (themeIcon) themeIcon.className = light ? 'bi bi-sun-fill' : 'bi bi-moon-fill';
        document.body.setAttribute('data-bs-theme', light ? 'light' : 'dark');
    }

    function storedThemeIsLight() {
        // React stores frost/midnight/graphite; 'light' is the older Django value.
        const stored = localStorage.getItem('theme') || 'dark';
        return stored === 'light' || stored === 'frost';
    }

    function toggleTheme() {
        const light = !storedThemeIsLight();
        localStorage.setItem('theme', light ? 'frost' : 'midnight');
        applyTheme(light);
    }

    function init() {
        if (window.bootstrap) {
            document.querySelectorAll('[data-bs-toggle="tooltip"]').forEach(function (el) {
                new bootstrap.Tooltip(el);
            });
            document.querySelectorAll('[data-bs-toggle="popover"]').forEach(function (el) {
                new bootstrap.Popover(el);
            });
        }

        applyTheme(storedThemeIsLight());
        const themeToggle = document.getElementById('theme-toggle');
        if (themeToggle) themeToggle.addEventListener('click', toggleTheme);

        // Menu entries for features that do not exist yet.
        document.addEventListener('click', function (event) {
            const link = event.target.closest('[data-coming-soon]');
            if (!link) return;
            event.preventDefault();
            alert(link.dataset.comingSoon);
        });

        const backToTop = document.getElementById('backToTop');
        if (backToTop) {
            backToTop.addEventListener('click', function () {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
            window.addEventListener('scroll', function () {
                backToTop.style.display = window.pageYOffset > 300 ? 'block' : 'none';
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
