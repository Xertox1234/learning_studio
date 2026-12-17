# Error boundaries

Error boundaries are React components that catch JavaScript errors in their child tree, log them, and show a fallback UI instead of the crashed tree. This app has one general boundary and one specialized wrapper for the code editor.

## Main error boundary

**Location:** `frontend/src/components/common/ErrorBoundary.jsx`

A class component. `componentDidCatch` logs the error with `console.error` and stores the error, its info, and a generated event ID in state. That is the whole of its reporting: it sends nothing to the backend, and there is no `/api/v1/error-report/` endpoint.

Props:

- `title` (string): error heading. Defaults to "Something went wrong".
- `message` (string): error message shown under the heading.
- `showDetails` (boolean, default `false`): show the technical details panel. The panel renders only when `showDetails` is true **and** `import.meta.env.DEV` is true, so details never appear in a production build.
- `fallback` (function): custom fallback renderer, called as `fallback(error, errorInfo, retry)`. When given, it replaces the default UI entirely.

The default fallback offers three actions: Try Again (clears the error state and re-renders the children), Reload Page, and Go Home. It also shows the event ID so a user can quote it to support. Event IDs look like `err_<timestamp>_<random>` and exist only in the page; nothing records them server-side.

### App-level wiring

`App.jsx` wraps the whole application:

```jsx
<ErrorBoundary
  title="Application Error"
  message="Something went wrong with the Learning Studio application."
  showDetails={true}
>
  {/* Rest of app */}
</ErrorBoundary>
```

Because `showDetails` still requires `import.meta.env.DEV`, this shows details in development only.

Everything else in the app relies on this boundary. That includes the forum (`frontend/src/forum/`), the tutor (provided through `StepTutorProvider`), and the puzzle exercise components (`FillBlankPuzzle`, `PuzzleCard`): none of them has its own boundary.

## Code editor error boundary

**Location:** `frontend/src/components/code-editor/CodeEditorErrorBoundary.jsx`

A function component that composes the main boundary rather than inheriting from it: it renders `ErrorBoundary` with a custom `fallback`, a code-editor-specific title and message, and `showDetails={true}`. Its only prop is `children`.

The fallback explains common causes (invalid code template or widget configuration, theme switching while the editor is active, browser extension interference, memory constraints) and offers Reset Code Editor (the boundary's retry) and Reload Page.

Current use: only `frontend/src/pages/CodeMirrorDemoPage.jsx` wraps its editors in this boundary. The puzzle UI (`FillBlankPuzzle`, `PuzzleCard`) is not wrapped in it, so an error there falls through to the app-level boundary.

```jsx
<CodeEditorErrorBoundary>
  <InteractiveCodeEditor {...props} />
</CodeEditorErrorBoundary>
```

## Development vs production

- Development (`import.meta.env.DEV`): with `showDetails`, the error message, stack trace, and component stack appear in an expandable panel, and the error is always in the console.
- Production: only the friendly message and the recovery buttons appear. The error is still logged to the console and nowhere else.

## Testing a boundary by hand

Throw from a component in development and confirm the fallback appears:

```jsx
useEffect(() => {
  if (import.meta.env.DEV) {
    throw new Error('Test error boundary')
  }
}, [])
```

Note that an error thrown in an effect like this reaches the boundary through React's error handling for the commit phase; a plain render-time `throw` in a test component is the more direct check.

## Security notes

- Stack traces render only in development builds (the `import.meta.env.DEV && showDetails` gate).
- No error data leaves the browser, so there is no reporting endpoint to validate or rate-limit. If one is added later, it will need its own validation, sanitising, and rate limiting, and this document should be updated then.
