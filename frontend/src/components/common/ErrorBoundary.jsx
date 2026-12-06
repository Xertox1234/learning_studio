import React from 'react'
import { AlertTriangle, RefreshCw, Home, Bug } from 'lucide-react'

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { 
      hasError: false, 
      error: null, 
      errorInfo: null,
      eventId: null
    }
  }

  static getDerivedStateFromError(error) {
    // Update state so the next render will show the fallback UI
    return { hasError: true }
  }

  componentDidCatch(error, errorInfo) {
    // Log the error for debugging and monitoring
    console.error('Error caught by boundary:', error, errorInfo)
    
    this.setState({
      error: error,
      errorInfo: errorInfo,
      eventId: this.generateEventId()
    })
  }

  generateEventId = () => {
    return `err_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  handleRetry = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      eventId: null
    })
  }

  handleReload = () => {
    window.location.reload()
  }

  handleGoHome = () => {
    window.location.href = '/'
  }

  render() {
    if (this.state.hasError) {
      const { error, errorInfo, eventId } = this.state
      const { fallback, showDetails = false, title, message } = this.props

      // If a custom fallback is provided, use it
      if (fallback) {
        return fallback(error, errorInfo, this.handleRetry)
      }

      return (
        <div className="min-h-[400px] flex items-center justify-center p-4">
          <div className="max-w-2xl w-full">
            <div className="bg-danger-wash border border-edge-strong rounded-lg p-6">
              {/* Error Icon and Title */}
              <div className="flex items-center mb-4">
                <div className="shrink-0">
                  <AlertTriangle className="h-8 w-8 text-danger" />
                </div>
                <div className="ml-3">
                  <h3 className="text-lg font-medium text-strong">
                    {title || 'Something went wrong'}
                  </h3>
                  <p className="text-sm text-default mt-1">
                    {message || 'An unexpected error occurred while loading this content.'}
                  </p>
                </div>
              </div>

              {/* Error Details (Development Mode) */}
              {import.meta.env.DEV && showDetails && (
                <div className="mb-6">
                  <details className="group">
                    <summary className="cursor-pointer text-sm font-medium text-strong flex items-center gap-2 hover:text-head">
                      <Bug className="h-4 w-4" />
                      Error Details (Development)
                      <span className="text-xs bg-wash-strong text-default px-2 py-1 rounded-sm">
                        {eventId}
                      </span>
                    </summary>
                    <div className="mt-3 text-xs bg-code text-code-plain p-3 rounded-sm border border-edge">
                      <div className="mb-2">
                        <strong>Error:</strong> {error?.toString()}
                      </div>
                      {error?.stack && (
                        <div className="mb-2">
                          <strong>Stack Trace:</strong>
                          <pre className="mt-1 text-xs overflow-auto max-h-40 whitespace-pre-wrap">
                            {error.stack}
                          </pre>
                        </div>
                      )}
                      {errorInfo?.componentStack && (
                        <div>
                          <strong>Component Stack:</strong>
                          <pre className="mt-1 text-xs overflow-auto max-h-32 whitespace-pre-wrap">
                            {errorInfo.componentStack}
                          </pre>
                        </div>
                      )}
                    </div>
                  </details>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={this.handleRetry}
                  className="inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-on-go bg-go hover:bg-go-hover active:bg-go-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus transition-colors"
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Try Again
                </button>
                
                <button
                  onClick={this.handleReload}
                  className="inline-flex items-center justify-center px-4 py-2 border border-chip-edge text-sm font-medium rounded-md text-strong bg-chip hover:bg-wash focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus transition-colors"
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Reload Page
                </button>
                
                <button
                  onClick={this.handleGoHome}
                  className="inline-flex items-center justify-center px-4 py-2 border border-chip-edge text-sm font-medium rounded-md text-strong bg-chip hover:bg-wash focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus transition-colors"
                >
                  <Home className="h-4 w-4 mr-2" />
                  Go Home
                </button>
              </div>

              {/* Help Text */}
              <div className="mt-4 pt-4 border-t border-edge">
                <p className="text-xs text-muted">
                  If this problem persists, please contact support
                  {eventId && (
                    <span className="ml-1">
                      with error ID: <code className="bg-wash-strong text-default px-1 rounded-sm">{eventId}</code>
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary