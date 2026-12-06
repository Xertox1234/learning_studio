import React, { useState, useEffect, useRef } from 'react'
import { MessageCircle, X, Send, Loader, Bot, User, Minimize2, Maximize2 } from 'lucide-react'
import { useTheme } from '../../contexts/ThemeContext'
import { sanitizeHTML } from '../../utils/sanitize'
import { apiRequest } from '../../utils/api'

const AIFloatingAssistant = ({
  exerciseContext = null,
  studentCode = '',
  className = ''
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [messages, setMessages] = useState([])
  const [inputMessage, setInputMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [quickActions, setQuickActions] = useState([])
  
  const { theme } = useTheme()
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  // Initialize with welcome message and context-aware quick actions
  useEffect(() => {
    if (exerciseContext && messages.length === 0) {
      const welcomeMessage = {
        id: Date.now(),
        type: 'ai',
        content: `Hi! I'm your AI programming assistant. I can help you with "${exerciseContext.title}". What would you like to know?`,
        timestamp: new Date()
      }
      setMessages([welcomeMessage])
      
      // Set context-aware quick actions
      setQuickActions([
        {
          id: 'explain_concept',
          label: 'Explain this concept',
          icon: '💡',
          prompt: 'Can you explain the main programming concept in this exercise?'
        },
        {
          id: 'real_world',
          label: 'Real-world usage',
          icon: '🌍', 
          prompt: 'How is this concept used in real-world programming?'
        },
        {
          id: 'debug_help',
          label: 'Help me debug',
          icon: '🐛',
          prompt: 'I\'m having trouble with my code. Can you help me debug it?'
        },
        {
          id: 'similar_examples',
          label: 'Show similar examples',
          icon: '📝',
          prompt: 'Can you show me similar examples of this concept?'
        },
        {
          id: 'best_practices',
          label: 'Best practices',
          icon: '⭐',
          prompt: 'What are the best practices for this concept?'
        },
        {
          id: 'career_relevance',
          label: 'Career relevance',
          icon: '💼',
          prompt: 'What jobs or careers use this programming concept?'
        }
      ])
    }
  }, [exerciseContext, messages.length])

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  // Handle sending messages to AI
  const sendMessage = async (messageContent) => {
    if (!messageContent.trim() || isLoading) return

    const userMessage = {
      id: Date.now(),
      type: 'user',
      content: messageContent,
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInputMessage('')
    setIsLoading(true)

    try {
      // Call AI assistance API
      // apiRequest sends the login cookie and the CSRF token.
      const response = await apiRequest('/api/v1/ai-assistance/', {
        method: 'POST',
        body: JSON.stringify({
          assistance_type: 'contextual_chat',
          content: messageContent,
          context: JSON.stringify({
            exercise: exerciseContext,
            student_code: studentCode,
            conversation_history: messages.slice(-5) // Last 5 messages for context
          }),
          difficulty_level: exerciseContext?.difficulty || 'beginner'
        })
      })

      const data = await response.json()
      
      const aiMessage = {
        id: Date.now() + 1,
        type: 'ai',
        content: data.response || data.error_message || 'I apologize, but I encountered an error. Please try again.',
        timestamp: new Date()
      }

      setMessages(prev => [...prev, aiMessage])
    } catch (error) {
      console.error('AI chat error:', error)
      const errorMessage = {
        id: Date.now() + 1,
        type: 'ai',
        content: 'I\'m experiencing some technical difficulties. Please try again in a moment.',
        timestamp: new Date()
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const handleInputSubmit = (e) => {
    e.preventDefault()
    sendMessage(inputMessage)
  }

  const handleQuickAction = (action) => {
    sendMessage(action.prompt)
  }

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleInputSubmit(e)
    }
  }

  const toggleAssistant = () => {
    setIsOpen(!isOpen)
    if (!isOpen) {
      // Focus input when opening
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }

  const formatTime = (timestamp) => {
    return timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  return (
    <>
      {/* Floating Button */}
      {!isOpen && (
        <button
          onClick={toggleAssistant}
          className={`fixed bottom-6 right-6 w-16 h-16 bg-go text-on-go hover:bg-go-hover active:bg-go-press rounded-full shadow-2xl hover:shadow-3xl transform hover:scale-110 transition-all duration-300 z-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus flex items-center justify-center ${className}`}
        >
          <div className="relative">
            <Bot className="w-7 h-7" />
            {/* Pulse animation */}
            <div className="absolute inset-0 rounded-full bg-go opacity-30 animate-ping motion-reduce:animate-none"></div>
          </div>
        </button>
      )}

      {/* Chat Interface */}
      {isOpen && (
        <div className={`fixed bottom-6 right-6 w-96 max-w-[calc(100vw-3rem)] h-[600px] max-h-[calc(100dvh-6rem)] bg-panel rounded-2xl shadow-2xl border border-edge flex flex-col z-50 ${isMinimized ? 'h-16' : ''} transition-all duration-300`}>
          
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-edge rounded-t-2xl bg-panel-raised text-strong">
            <div className="flex items-center space-x-3">
              <div className="relative">
                <Bot className="w-6 h-6 text-accent" />
                <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-success rounded-full border-2 border-panel"></div>
              </div>
              <div>
                <h3 className="font-semibold text-sm">AI Assistant</h3>
                <p className="text-xs text-muted">Ready to help</p>
              </div>
            </div>
            
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1 hover:bg-wash-strong rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1 hover:bg-wash-strong rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              {/* Quick Actions */}
              {quickActions.length > 0 && messages.length <= 1 && (
                <div className="p-3 border-b border-edge">
                  <p className="text-xs text-default mb-2">Quick actions:</p>
                  <div className="grid grid-cols-2 gap-2">
                    {quickActions.slice(0, 4).map((action) => (
                      <button
                        key={action.id}
                        onClick={() => handleQuickAction(action)}
                        className="p-2 text-xs bg-chip border border-chip-edge text-strong hover:bg-wash-strong rounded-lg transition-colors text-left flex items-center space-x-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        <span>{action.icon}</span>
                        <span className="truncate">{action.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`max-w-[80%] ${message.type === 'user' ? 'order-2' : 'order-1'}`}>
                      <div className={`flex items-start space-x-2 ${message.type === 'user' ? 'flex-row-reverse space-x-reverse' : ''}`}>
                        <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${message.type === 'user' ? 'bg-go' : 'bg-info-wash'}`}>
                          {message.type === 'user' ? (
                            <User className="w-4 h-4 text-on-go" />
                          ) : (
                            <Bot className="w-4 h-4 text-accent" />
                          )}
                        </div>
                        <div className={`rounded-2xl px-4 py-2 ${message.type === 'user' ? 'bg-go text-on-go' : 'bg-wash-strong text-strong'}`}>
                          <p
                            className="text-sm whitespace-pre-wrap"
                            dangerouslySetInnerHTML={{
                              __html: sanitizeHTML(message.content, { mode: 'strict' })
                            }}
                          />
                          <p className="text-xs opacity-70 mt-1">{formatTime(message.timestamp)}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                
                {/* Loading indicator */}
                {isLoading && (
                  <div className="flex justify-start">
                    <div className="flex items-start space-x-2">
                      <div className="w-8 h-8 rounded-full bg-info-wash flex items-center justify-center">
                        <Bot className="w-4 h-4 text-accent" />
                      </div>
                      <div className="bg-wash-strong rounded-2xl px-4 py-2">
                        <div className="flex items-center space-x-2 text-default">
                          <Loader className="w-4 h-4 animate-spin" />
                          <span className="text-sm">Thinking...</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="p-4 border-t border-edge">
                <form onSubmit={handleInputSubmit} className="flex space-x-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder="Ask me anything about programming..."
                    className="flex-1 px-4 py-2 border border-chip-edge bg-chip text-strong placeholder:text-muted rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus text-sm"
                    disabled={isLoading}
                  />
                  <button
                    type="submit"
                    disabled={!inputMessage.trim() || isLoading}
                    className="w-10 h-10 bg-go text-on-go hover:bg-go-hover active:bg-go-press rounded-full flex items-center justify-center hover:shadow-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}

export default AIFloatingAssistant