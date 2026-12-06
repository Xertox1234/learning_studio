import React from 'react'
import ErrorBoundary from '../common/ErrorBoundary'
import { Bot, Zap, RefreshCw, MessageSquare } from 'lucide-react'

/**
 * Specialized error boundary for AI components
 * Handles AI assistant and chat-specific errors with graceful degradation
 */
const AIErrorBoundary = ({ children }) => {
  const fallback = (error, errorInfo, retry) => (
    <div className="min-h-[250px] flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <div className="bg-danger-wash border border-edge-strong rounded-lg p-6">
          {/* AI Assistant Icon and Title */}
          <div className="flex items-center mb-4">
            <div className="shrink-0">
              <div className="flex items-center justify-center h-10 w-10 rounded-full bg-danger-wash">
                <Bot className="h-6 w-6 text-danger" />
              </div>
            </div>
            <div className="ml-3">
              <h3 className="text-lg font-medium text-danger">
                AI Assistant Error
              </h3>
              <p className="text-sm text-danger mt-1">
                The AI assistant encountered an error and is temporarily unavailable.
              </p>
            </div>
          </div>

          {/* AI Service Status */}
          <div className="mb-4 p-3 bg-info-wash border border-edge rounded-sm">
            <div className="flex items-center">
              <Zap className="h-4 w-4 text-accent mr-2" />
              <div>
                <h4 className="text-sm font-medium text-default">
                  Alternative Options
                </h4>
                <p className="text-xs text-default mt-1">
                  You can still access all learning content and exercises while we restore AI features.
                </p>
              </div>
            </div>
          </div>

          {/* Recovery Actions */}
          <div className="flex flex-col gap-2">
            <button
              onClick={retry}
              className="inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-on-go bg-go hover:bg-go-hover active:bg-go-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus transition-colors"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Retry AI Assistant
            </button>
            
            <button
              onClick={() => window.location.href = '/community'}
              className="inline-flex items-center justify-center px-4 py-2 border border-edge-strong text-sm font-medium rounded-md text-danger bg-panel hover:bg-danger-wash focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus transition-colors"
            >
              <MessageSquare className="h-4 w-4 mr-2" />
              Ask Community Instead
            </button>
          </div>

          {/* Fallback Options */}
          <div className="mt-4 pt-4 border-t border-edge">
            <p className="text-xs text-danger">
              Need help right now? Check our 
              <a href="/docs" className="ml-1 underline hover:text-danger">
                documentation
              </a> or visit the 
              <a href="/community" className="ml-1 underline hover:text-danger">
                community forum
              </a>.
            </p>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <ErrorBoundary
      fallback={fallback}
      title="AI Assistant Error"
      message="The AI assistant is temporarily unavailable due to an error."
      showDetails={false}
    >
      {children}
    </ErrorBoundary>
  )
}

export default AIErrorBoundary