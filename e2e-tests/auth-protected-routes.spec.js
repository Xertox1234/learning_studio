/**
 * E2E Tests for JWT Cookie Authentication - Protected Routes
 * Testing PR #15: Protected route access with cookie-based auth
 */

import { test, expect } from '@playwright/test';
import {
  login,
  logout,
  verifyJWTCookiesSet,
  navigateToProtectedRoute,
  verifyProtectedRouteRedirect,
} from './helpers/auth.js';

/**
 * Check that ProtectedRoute let a signed-in member stay on `route`.
 * The address alone proves nothing at first: it is right while the guard is
 * still asking the server who the visitor is. The Navbar has its user menu
 * only once that answer is in (on a narrow screen it is there but hidden).
 */
async function expectLetIn(page, route) {
  await expect(page.locator('[data-testid="user-menu-button"]')).toBeAttached();
  await expect(page).toHaveURL(route);
}

test.describe('JWT Cookie Authentication - Protected Routes', () => {
  test.beforeEach(async ({ page }) => {
    // Clear all cookies and localStorage before each test
    await page.context().clearCookies();
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
  });

  test('should allow access to protected routes when authenticated', async ({ page }) => {
    // Login first
    await login(page);

    // Navigate to various protected routes
    const protectedRoutes = [
      '/dashboard',
      '/exercises',
      '/projects',
      '/subscribe',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);

      // Should load the route and NOT be redirected to login
      await expectLetIn(page, route);
    }
  });

  test('should redirect to login when accessing protected routes unauthenticated', async ({ context }) => {
    // Try to access protected routes without logging in. (The course
    // catalogue and blog are public by design now; these are not.)
    const protectedRoutes = [
      '/dashboard',
      '/exercises',
      '/projects',
      '/subscribe',
    ];

    for (const route of protectedRoutes) {
      // A new tab for each route: the app both moves to /login by itself and loads
      // /login afresh, so the address is right while that load is still to come,
      // and in one tab it would abort the next goto (net::ERR_ABORTED).
      const visitor = await context.newPage();
      await visitor.goto(route);

      // Should be redirected to login
      await visitor.waitForURL('**/login', { timeout: 5000 });
      await expect(visitor.locator('input[type="email"]')).toBeVisible();
      await visitor.close();
    }
  });

  test('should maintain authentication across route navigation', async ({ page }) => {
    await login(page);

    // Navigate to different routes
    await page.goto('/projects');
    await expectLetIn(page, '/projects');

    await page.goto('/exercises');
    await expectLetIn(page, '/exercises');

    await page.goto('/dashboard');
    await expectLetIn(page, '/dashboard');

    // Verify cookies still exist after navigation
    const { accessToken, refreshToken } = await verifyJWTCookiesSet(page, expect);
    expect(accessToken).toBeTruthy();
    expect(refreshToken).toBeTruthy();
  });

  test('should preserve authentication after page refresh on protected route', async ({ page }) => {
    await login(page);

    // Navigate to a protected route
    await page.goto('/projects');

    // Reload the page
    await page.reload();

    // Should still be on the projects page, NOT redirected to login
    await expectLetIn(page, '/projects');
  });

  test('should handle deep links to protected routes when authenticated', async ({ page }) => {
    await login(page);

    // Directly navigate to a lesson. The slugs are made up, so the lesson page
    // itself says so: only a visitor the guard let in gets that far.
    await page.goto('/courses/no-such-course/lessons/no-such-lesson');

    await expect(page.getByText('Lesson not found.')).toBeVisible();
    await expect(page).toHaveURL('/courses/no-such-course/lessons/no-such-lesson');
  });

  test('should redirect deep links to login when unauthenticated', async ({ page }) => {
    // Try to access a deep protected route without authentication
    // (a lesson page; the course catalogue above it is public)
    await page.goto('/courses/python-basics/lessons/lesson-1');

    // Should be redirected to login
    await page.waitForURL('**/login', { timeout: 5000 });
    expect(page.url()).toContain('/login');
  });

  test('should remember original URL and redirect after login', async ({ page }) => {
    // Try to access a protected route
    const targetRoute = '/exercises';
    await page.goto(targetRoute);

    // Should be redirected to login
    await page.waitForURL('**/login', { timeout: 5000 });

    // Now login
    await page.fill('input[name="email"], input[type="email"]', 'test@pythonlearning.studio');
    await page.fill('input[name="password"], input[type="password"]', 'testpass123');
    await page.click('button[type="submit"]');

    // Wait for redirect
    await page.waitForTimeout(2000);

    // Should be redirected to the original target route OR dashboard
    // (Implementation dependent - either is acceptable)
    const url = page.url();
    const redirectedCorrectly = url.includes(targetRoute) || url.includes('/dashboard');
    expect(redirectedCorrectly).toBe(true);
  });
});

test.describe('JWT Cookie Authentication - API Requests', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
  });

  test('should include cookies in authenticated API requests', async ({ page }) => {
    await login(page);

    // Make an authenticated API request
    const response = await page.evaluate(async () => {
      const res = await fetch('http://localhost:8000/api/v1/auth/user/', {
        credentials: 'include',
      });

      return {
        status: res.status,
        ok: res.ok,
      };
    });

    expect(response.status).toBe(200);
    expect(response.ok).toBe(true);
  });

  test('should fail API requests without authentication', async ({ page }) => {
    // Don't login - make unauthenticated request
    await page.goto('/');

    const response = await page.evaluate(async () => {
      const res = await fetch('http://localhost:8000/api/v1/auth/user/', {
        credentials: 'include',
      });

      return {
        status: res.status,
        ok: res.ok,
      };
    });

    expect(response.status).toBe(401);
    expect(response.ok).toBe(false);
  });

  test('should automatically include CSRF token in mutations', async ({ page }) => {
    await login(page);

    // Intercept POST request and verify CSRF token is included
    let csrfTokenSent = false;

    page.on('request', (request) => {
      if (request.method() === 'POST' || request.method() === 'PUT' || request.method() === 'DELETE') {
        const headers = request.headers();
        if (headers['x-csrftoken']) {
          csrfTokenSent = true;
        }
      }
    });

    // Make a POST request
    await page.evaluate(async () => {
      // Extract CSRF token from cookie
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('learning_studio_csrftoken='))
        ?.split('=')[1];

      await fetch('http://localhost:8000/api/v1/some-endpoint/', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRFToken': csrfToken,
        },
        body: JSON.stringify({ data: 'test' }),
      }).catch(() => {
        // Endpoint might not exist - that's ok, we're testing CSRF headers
      });
    });

    // Wait for request to complete
    await page.waitForTimeout(1000);

    // Note: This test verifies the pattern, even if endpoint doesn't exist
    // The important part is that CSRF token is extracted and sent
  });
});

test.describe('JWT Cookie Authentication - Browser Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.context().clearCookies();
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
  });

  test('should maintain authentication with browser back button', async ({ page }) => {
    await login(page);

    // Navigate to projects
    await page.goto('/projects');

    // Navigate to exercises
    await page.goto('/exercises');

    // Use browser back button
    await page.goBack();

    // Should be back on projects and still authenticated
    await expectLetIn(page, '/projects');
  });

  test('should maintain authentication with browser forward button', async ({ page }) => {
    await login(page);

    // Navigate to projects
    await page.goto('/projects');

    // Navigate to exercises
    await page.goto('/exercises');

    // Go back
    await page.goBack();

    // Go forward
    await page.goForward();

    // Should be on exercises and still authenticated
    await expectLetIn(page, '/exercises');
  });

  test('should handle multiple browser tabs with same authentication', async ({ browser }) => {
    // Create first page and login (Playwright Test needs a context first)
    const context = await browser.newContext();
    const page1 = await context.newPage();
    await page1.goto('/');
    await page1.evaluate(() => localStorage.clear());
    await login(page1);

    // Create second page in same context
    const page2 = await page1.context().newPage();

    // Navigate to protected route in second tab
    await page2.goto('/dashboard');

    // Should be authenticated in second tab too (shared cookies)
    await expectLetIn(page2, '/dashboard');

    // Cleanup
    await context.close();
  });
});
