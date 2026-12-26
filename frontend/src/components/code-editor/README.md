# CodeMirror 6 Components

This directory contains CodeMirror 6 React components for the Learning Studio frontend.

## Components

### ReadOnlyCodeBlock

A read-only CodeMirror 6 component for displaying syntax-highlighted code blocks in lessons and documentation.

**Features:**
- Syntax highlighting for Python, JavaScript, Java, C++, HTML, CSS
- Automatic theme switching (light/dark mode)
- Read-only display with line numbers
- Clean, bordered appearance matching the design system
- Performance optimized for multiple code blocks

**Usage:**
```jsx
import { ReadOnlyCodeBlock } from '../components/code-editor'

// Basic usage
<ReadOnlyCodeBlock 
  code="print('Hello, World!')" 
  language="python" 
/>

// With custom options
<ReadOnlyCodeBlock 
  code={codeString}
  language="javascript"
  showLineNumbers={true}
  className="my-custom-class"
/>
```

**Supported Languages:**
- `python` - Python syntax highlighting
- `javascript` / `js` - JavaScript syntax highlighting
- `java` - Java syntax highlighting
- `cpp` / `c++` - C++ syntax highlighting
- `html` - HTML syntax highlighting
- `css` - CSS syntax highlighting
- `text` - Plain text (no highlighting)

**Integration with LessonContent:**

The component is automatically used by the `LessonContent` component in `WagtailLessonPage.jsx` to render markdown-style code blocks:

```markdown
## Python Example

Here's a simple Python function:

```python
def fibonacci(n):
    if n <= 1:
        return n
    return fibonacci(n-1) + fibonacci(n-2)

# Generate first 10 numbers
for i in range(10):
    print(f"F({i}) = {fibonacci(i)}")
```

This will be rendered with proper Python syntax highlighting.
```

**Theme Integration:**

Every editor uses one theme, `tokenEditorTheme(isDark)` from `tokenTheme.ts`, with its syntax colours in `tokenHighlighting`. The theme holds no colour of its own: each value is a role token (`var(--t-…)`, defined in `src/styles/tokens.css`), so the editor follows the page theme without being rebuilt. The lesson puzzles take the same colours from `tokenHighlightSpec`, through `components/puzzle/answerColours.ts`, because they colour the code as the learner has filled it in.
- **Light (frost)**, **Dark (midnight)** and **Ultra Dark (graphite)** all come from the same tokens.
- The only theme-dependent input is a single dark flag, `theme !== 'frost'` (from `useTheme()`), passed to `tokenEditorTheme` so CodeMirror knows whether to treat the editor as dark.
- Do not add hard-coded colours or `dark:` variants here; `npm run lint` runs `scripts/check-colours.mjs`, which rejects them. Per-editor layout (padding, border, font size) stays in each component.

### InteractiveCodeEditor

Interactive CodeMirror 6 component for fill-in-the-blank exercises with widget support.

### FillBlankPuzzle

A fill-in-the-blank exercise built on the puzzle module (`../puzzle`): blanks typed inside the code line, Check with the shared grader (exact match after trimming, or an alternative solution), progressive hints that count wrong checks, and Run once every blank is right.

### AdvancedCodePlayground

Full-featured code editor with execution capabilities.

## Dependencies

- `@uiw/react-codemirror` - React wrapper for CodeMirror 6
- `@codemirror/lang-*` - Language support packages
- `@codemirror/view` - Editor view components
- `@codemirror/state` - Editor state management