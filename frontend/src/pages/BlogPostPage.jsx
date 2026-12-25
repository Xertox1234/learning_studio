import React, { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { usePageTitle } from '../utils/usePageTitle'
import { Calendar, Clock, User, ArrowLeft, ExternalLink, Copy, Check, Tag, ChevronRight } from 'lucide-react'
import { api } from '../utils/api'
import { ReadOnlyCodeBlock } from '../components/code-editor'
import { sanitizeHTML } from '../utils/sanitize'
import clsx from 'clsx'

export default function BlogPostPage() {
  const { slug } = useParams()
  const [post, setPost] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  usePageTitle(loading ? null : error ? error.heading : post?.seo_title || post?.title)
  const latestRequest = useRef(0)
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [readingProgress, setReadingProgress] = useState(0)

  useEffect(() => {
    fetchPost()
  }, [slug])

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY
      const docHeight = document.documentElement.scrollHeight - window.innerHeight
      const progress = scrollTop / docHeight
      setReadingProgress(Math.min(progress, 1))
    }

    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const fetchPost = async () => {
    // Only the newest request may change the page: an older answer can arrive late.
    const request = ++latestRequest.current
    try {
      setLoading(true)
      const response = await api.get(`/blog/${slug}/`)
      if (request !== latestRequest.current) return
      setPost(response.data)
      setError(null)
    } catch (err) {
      if (request !== latestRequest.current) return
      console.error('Error fetching blog post:', err)
      setError(
        err.response?.status === 404
          ? { heading: 'Post Not Found', text: 'Blog post not found.' }
          : { heading: 'Post Could Not Be Loaded', text: 'Failed to load blog post. Please try again later.' }
      )
    } finally {
      if (request === latestRequest.current) setLoading(false)
    }
  }

  const formatDate = (dateString) => {
    if (!dateString) return ''
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopiedUrl(true)
      setTimeout(() => setCopiedUrl(false), 2000)
    } catch (err) {
      console.error('Failed to copy URL:', err)
    }
  }

  const renderBlockContent = (block) => {
    switch (block.type) {
      case 'paragraph':
        return (
          <div
            className="prose prose-lg max-w-none mb-6 text-default leading-relaxed [&_a]:text-accent [&_a]:underline"
            dangerouslySetInnerHTML={{ __html: sanitizeHTML(block.value, { mode: 'rich' }) }}
          />
        )
      
      case 'heading':
        return (
          <h2 className="text-3xl font-bold mt-12 mb-6 first:mt-0 text-strong border-b border-edge pb-3">
            {block.value}
          </h2>
        )
      
      case 'code':
        return (
          <div className="mb-8">
            {block.value.caption && (
              <div className="text-sm text-default mb-3 font-medium flex items-center">
                <span className="mr-2">📝</span>
                {block.value.caption}
              </div>
            )}
            <div className="relative rounded-xl overflow-hidden border border-edge shadow-lg">
              <div className="bg-wash px-4 py-2 border-b border-edge flex items-center justify-between">
                <span className="text-sm font-medium text-default">
                  {block.value.language || 'code'}
                </span>
                <div className="flex space-x-1">
                  <div className="w-3 h-3 bg-chip-edge rounded-full"></div>
                  <div className="w-3 h-3 bg-chip-edge rounded-full"></div>
                  <div className="w-3 h-3 bg-chip-edge rounded-full"></div>
                </div>
              </div>
              <ReadOnlyCodeBlock
                code={block.value.code}
                language={block.value.language || 'text'}
                showLineNumbers={true}
              />
            </div>
          </div>
        )
      
      case 'callout':
        const calloutStyles = {
          info: 'bg-info-wash border-edge-strong',
          warning: 'bg-wash border-edge-strong',
          tip: 'bg-success-wash border-edge-strong',
          danger: 'bg-danger-wash border-edge-strong'
        }
        
        const calloutIcons = {
          info: '💡',
          warning: '⚠️',
          tip: '✨',
          danger: '⚡'
        }
        
        const calloutColors = {
          info: 'text-accent',
          warning: 'text-default',
          tip: 'text-success',
          danger: 'text-danger'
        }
        
        return (
          <div className={clsx(
            'border-l-4 rounded-lg p-6 mb-8 shadow-xs',
            calloutStyles[block.value.type] || calloutStyles.info
          )}>
            {block.value.title && (
              <div className={clsx(
                'flex items-center font-bold mb-3 text-lg',
                calloutColors[block.value.type] || calloutColors.info
              )}>
                <span className="mr-3 text-xl">{calloutIcons[block.value.type] || calloutIcons.info}</span>
                {block.value.title}
              </div>
            )}
            <div
              className="prose max-w-none text-default [&_a]:text-accent [&_a]:underline"
              dangerouslySetInnerHTML={{ __html: sanitizeHTML(block.value.text, { mode: 'rich' }) }}
            />
          </div>
        )
      
      case 'quote':
        return (
          <blockquote className="relative border-l-4 border-edge-strong pl-8 py-6 mb-8 bg-wash rounded-r-lg shadow-xs">
            <div className="absolute top-4 left-2 text-accent text-4xl font-serif">“</div>
            <div className="prose prose-lg max-w-none text-default italic font-medium leading-relaxed">
              {block.value.text}
            </div>
            {block.value.attribution && (
              <cite className="block mt-4 text-sm font-semibold text-accent not-italic flex items-center">
                <span className="mr-2">—</span>
                {block.value.attribution}
              </cite>
            )}
          </blockquote>
        )
      
      default:
        return null
    }
  }

  if (loading) {
    return (
      <div className="container-custom py-8">
        <div className="animate-pulse max-w-4xl mx-auto">
          <div className="h-4 bg-wash rounded-sm w-32 mb-4"></div>
          <div className="h-8 bg-wash rounded-sm w-3/4 mb-4"></div>
          <div className="h-4 bg-wash rounded-sm w-1/2 mb-8"></div>
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-4 bg-wash rounded-sm w-full"></div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="container-custom py-8">
        <div className="max-w-4xl mx-auto text-center">
          <div className="bg-danger-wash border border-edge-strong rounded-lg p-8">
            <h1 className="text-2xl font-semibold text-danger mb-4">{error.heading}</h1>
            <p role="alert" className="text-muted mb-6">{error.text}</p>
            <Link
              to="/blog"
              className="inline-flex items-center space-x-2 px-4 py-2 bg-go text-on-go rounded-md hover:bg-go-hover transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Blog</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Reading Progress Bar */}
      <div className="fixed top-0 left-0 w-full h-1 bg-wash-strong z-50">
        <div 
          className="h-full bg-accent transition-all duration-150 ease-out"
          style={{ width: `${readingProgress * 100}%` }}
        />
      </div>
      
      <div className="container-custom py-8">
        <div className="max-w-4xl mx-auto">
        {/* Breadcrumb */}
        <nav className="flex items-center space-x-2 text-sm text-muted mb-6">
          <Link to="/blog" className="hover:text-accent transition-colors">
            Blog
          </Link>
          <ChevronRight className="h-4 w-4" />
          <span className="text-strong">{post.title}</span>
        </nav>

        {/* Post Header */}
        <header className="mb-12">
          {/* Categories */}
          {post.categories.length > 0 && (
            <div className="flex flex-wrap gap-3 mb-6">
              {post.categories.map((category) => (
                <Link
                  key={category.id}
                  to={`/blog?category=${category.slug}`}
                  className="px-4 py-2 text-sm font-bold bg-info-wash text-accent border border-edge-strong rounded-full hover:bg-wash-strong transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {category.name}
                </Link>
              ))}
            </div>
          )}

          {/* Title */}
          <h1 className="text-4xl md:text-5xl font-medium tracking-tight mb-6 text-strong leading-tight">
            {post.title}
          </h1>

          {/* Intro */}
          {post.intro && (
            <p className="text-xl text-default mb-8 leading-relaxed font-medium">
              {post.intro}
            </p>
          )}

          {/* Meta Info */}
          <div className="flex flex-wrap items-center gap-8 pb-8 border-b border-edge">
            {post.author && (
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-info-wash text-accent border border-edge rounded-full flex items-center justify-center font-bold text-lg">
                  {post.author.display_name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="font-bold text-strong">
                    {post.author.display_name}
                  </div>
                  <div className="text-sm text-muted">Author</div>
                </div>
              </div>
            )}
            
            <div className="flex flex-wrap items-center gap-6 text-default">
              {post.date && (
                <div className="flex items-center space-x-2">
                  <Calendar className="h-5 w-5" />
                  <span className="font-medium">{formatDate(post.date)}</span>
                </div>
              )}
              
              {post.reading_time && (
                <div className="flex items-center space-x-2">
                  <Clock className="h-5 w-5" />
                  <span className="font-medium">
                    {post.reading_time} min read
                    {readingProgress > 0 && (
                      <span className="text-accent ml-2">
                        ({Math.max(1, Math.round(post.reading_time * (1 - readingProgress)))} min left)
                      </span>
                    )}
                  </span>
                </div>
              )}

              {post.ai_generated && (
                <div className="flex items-center px-4 py-2 bg-info-wash text-accent rounded-full font-semibold text-sm border border-edge">
                  <span className="mr-2">🤖</span>
                  AI Enhanced
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Post Content */}
        <article className="mb-8">
          {post.body.map((block, index) => (
            <div key={index}>
              {renderBlockContent(block)}
            </div>
          ))}
        </article>

        {/* AI Summary */}
        {post.ai_summary && (
          <div className="bg-wash rounded-lg p-6 mb-8">
            <h3 className="flex items-center text-lg font-semibold mb-3">
              <span className="mr-2">🤖</span>
              AI Summary
            </h3>
            <p className="text-muted">{post.ai_summary}</p>
          </div>
        )}

        {/* Tags */}
        {post.tags.length > 0 && (
          <div className="mb-8">
            <h3 className="text-lg font-semibold mb-3">Tags</h3>
            <div className="flex flex-wrap gap-2">
              {post.tags.map((tag, index) => (
                <span
                  key={index}
                  className="flex items-center space-x-1 px-3 py-1 text-sm bg-wash rounded-full"
                >
                  <Tag className="h-3 w-3" />
                  <span>#{tag}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Share Section */}
        <div className="border-t border-edge pt-8 mb-12">
          <div className="bg-panel border border-edge rounded-2xl p-8">
            <h3 className="text-2xl font-bold mb-2 text-strong">Share this article</h3>
            <p className="text-default mb-6">Help others discover this content</p>
            
            <div className="flex flex-wrap gap-4">
              <button
                onClick={() => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(window.location.href)}`, '_blank')}
                className="flex items-center space-x-3 px-6 py-3 bg-chip border border-chip-edge text-strong hover:bg-wash-strong rounded-full transition-colors font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <ExternalLink className="h-5 w-5" />
                <span>Share on Twitter</span>
              </button>
              
              <button
                onClick={() => window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.href)}`, '_blank')}
                className="flex items-center space-x-3 px-6 py-3 bg-chip border border-chip-edge text-strong hover:bg-wash-strong rounded-full transition-colors font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <ExternalLink className="h-5 w-5" />
                <span>Share on LinkedIn</span>
              </button>
              
              <button
                onClick={() => window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`, '_blank')}
                className="flex items-center space-x-3 px-6 py-3 bg-chip border border-chip-edge text-strong hover:bg-wash-strong rounded-full transition-colors font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <ExternalLink className="h-5 w-5" />
                <span>Share on Facebook</span>
              </button>
              
              <button
                onClick={copyUrl}
                className={clsx(
                  "flex items-center space-x-3 px-6 py-3 rounded-full transition-colors font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  copiedUrl 
                    ? "bg-success-wash text-success border-2 border-edge-strong"
                    : "bg-chip text-strong border-2 border-chip-edge hover:bg-wash-strong"
                )}
              >
                {copiedUrl ? (
                  <>
                    <Check className="h-5 w-5" />
                    <span>Link Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-5 w-5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Related Posts */}
        {post.related_posts.length > 0 && (
          <div className="border-t border-edge pt-12">
            <h3 className="text-3xl font-bold mb-2 text-strong">Continue Reading</h3>
            <p className="text-default mb-8">Explore more articles on similar topics</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {post.related_posts.map((relatedPost) => (
                <article key={relatedPost.id} className="group bg-panel rounded-2xl border border-edge hover:border-edge-strong transition-colors duration-200 overflow-hidden">
                  {/* Image placeholder */}
                  <div className="h-32 bg-info-wash relative overflow-hidden">
                    <div className="absolute top-2 right-2 bg-panel-raised text-default px-2 py-1 rounded-full text-xs font-medium">
                      {relatedPost.reading_time ? `${relatedPost.reading_time} min` : 'Quick read'}
                    </div>
                  </div>
                  
                  <div className="p-6">
                    <h4 className="font-bold mb-3 text-strong group-hover:text-accent transition-colors line-clamp-2 leading-snug">
                      <Link to={`/blog/${relatedPost.slug}`}>
                        {relatedPost.title}
                      </Link>
                    </h4>
                    <p className="text-default mb-4 line-clamp-3 text-sm leading-relaxed">
                      {relatedPost.intro}
                    </p>
                    <div className="flex items-center justify-between">
                      {relatedPost.date && (
                        <div className="flex items-center text-xs text-muted">
                          <Calendar className="h-3 w-3 mr-1" />
                          <span>{formatDate(relatedPost.date)}</span>
                        </div>
                      )}
                      <Link
                        to={`/blog/${relatedPost.slug}`}
                        className="text-accent hover:underline text-sm font-semibold flex items-center space-x-1 group/link"
                      >
                        <span>Read more</span>
                        <ChevronRight className="h-3 w-3 transition-transform group-hover/link:translate-x-1" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* Back to Blog */}
        <div className="mt-12 pt-8 border-t border-edge">
          <Link
            to="/blog"
            className="inline-flex items-center space-x-2 text-accent hover:underline transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to all posts</span>
          </Link>
        </div>
        </div>
      </div>
    </>
  )
}