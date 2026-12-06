import React from 'react'
import { Code, Play } from 'lucide-react'
import { useTheme } from '../contexts/ThemeContext'
import { ReadOnlyCodeBlock } from '../components/code-editor'
import RunButtonCodeEditor from '../components/code-editor/RunButtonCodeEditor'

export default function MinimalInteractiveDemo() {
  const { theme } = useTheme()

  // Sample data for components
  const runButtonExample = {
    title: "Your First Python Program",
    code: `print("Welcome to Python Learning Studio!")
print("Let's start learning Python together!")`,
    language: "python",
    mockOutput: `Welcome to Python Learning Studio!
Let's start learning Python together!`,
    aiExplanation: "This code demonstrates the print() function, which displays text on the screen. It's the foundation of all Python output!"
  }

  return (
    <div className="container-custom py-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold mb-4">Minimal Interactive Code Editors</h1>
          <p className="text-xl text-muted-foreground mb-6">
            Ultra-minimal CodeMirror components designed for Wagtail lesson integration
          </p>
          <div className="text-sm text-muted-foreground">
            These components look identical to ReadOnlyCodeBlock but add subtle interactivity
          </div>
        </div>

        {/* Component Showcase */}
        <div className="space-y-16">
          
          {/* 1. ReadOnlyCodeBlock (Baseline) */}
          <section>
            <div className="mb-8">
              <div className="flex items-center space-x-2 mb-4">
                <Code className="h-6 w-6 text-primary" />
                <h2 className="text-2xl font-bold">1. ReadOnlyCodeBlock (Baseline)</h2>
              </div>
              <p className="text-muted-foreground">
                Current read-only code display - the visual standard our interactive components match
              </p>
            </div>
            
            <div className="bg-card border rounded-lg p-6">
              <div className="flex items-center space-x-2 mb-4">
                <Code className="h-5 w-5 text-primary" />
                <h3 className="text-lg font-semibold">{runButtonExample.title}</h3>
              </div>
              
              <ReadOnlyCodeBlock
                code={runButtonExample.code}
                language={runButtonExample.language}
                showLineNumbers={true}
              />
              
              <div className="mt-4 text-sm text-muted-foreground">
                ↑ Pure read-only display - no interactivity
              </div>
            </div>
          </section>

          {/* 2. RunButtonCodeEditor */}
          <section>
            <div className="mb-8">
              <div className="flex items-center space-x-2 mb-4">
                <Play className="h-6 w-6 text-primary" />
                <h2 className="text-2xl font-bold">2. RunButtonCodeEditor</h2>
              </div>
              <p className="text-muted-foreground">
                Identical visual appearance with a subtle floating button: it shows the author's expected output, or really runs Python when there is none
              </p>
            </div>
            
            <div className="bg-card border rounded-lg p-6">
              <div className="flex items-center space-x-2 mb-4">
                <Play className="h-5 w-5 text-primary" />
                <h3 className="text-lg font-semibold">Interactive Code Example</h3>
              </div>
              
              <RunButtonCodeEditor
                code={runButtonExample.code}
                language={runButtonExample.language}
                title={runButtonExample.title}
                mockOutput={runButtonExample.mockOutput}
                aiExplanation={runButtonExample.aiExplanation}
                showLineNumbers={true}
              />
              
              <div className="mt-4 text-sm text-muted-foreground">
                ↑ Click "Show output" to see the author's expected output; "Explanation" opens the author's note
              </div>
            </div>
          </section>

          {/* Visual Comparison */}
          <section className="border-t pt-12">
            <div className="mb-8">
              <h2 className="text-2xl font-bold mb-4">Visual Comparison</h2>
              <p className="text-muted-foreground">
                All components maintain the same visual baseline with minimal additional UI elements
              </p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-lg font-semibold mb-3">Before Interaction</h3>
                <div className="text-sm text-muted-foreground mb-4">
                  Components look identical to ReadOnlyCodeBlock
                </div>
                <ReadOnlyCodeBlock
                  code="print('Hello, World!')"
                  language="python"
                  showLineNumbers={true}
                />
              </div>
              
              <div>
                <h3 className="text-lg font-semibold mb-3">After Interaction</h3>
                <div className="text-sm text-muted-foreground mb-4">
                  Subtle interactive elements appear only when needed
                </div>
                <RunButtonCodeEditor
                  code="print('Hello, World!')"
                  language="python"
                  showLineNumbers={true}
                  mockOutput="Hello, World!"
                />
              </div>
            </div>
          </section>

          {/* Integration Notes */}
          <section className="bg-muted/30 rounded-lg p-8">
            <h2 className="text-2xl font-bold mb-4">Integration with Wagtail Lessons</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div>
                <h3 className="font-semibold mb-2">New Content Block Types</h3>
                <ul className="space-y-1 text-muted-foreground">
                  <li>• <code>runnable_code_example</code> → RunButtonCodeEditor</li>
                  <li>• <code>fill_blank_code</code>, <code>multiple_choice_code</code>, <code>tap_build_code</code> → the step player's puzzle cards</li>
                </ul>
              </div>
              <div>
                <h3 className="font-semibold mb-2">Design Principles</h3>
                <ul className="space-y-1 text-muted-foreground">
                  <li>• Ultra-minimal visual footprint</li>
                  <li>• Identical styling to ReadOnlyCodeBlock</li>
                  <li>• Progressive disclosure of functionality</li>
                  <li>• Optional author's explanation</li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}