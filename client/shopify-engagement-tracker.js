// Proactive Engagement System for Shopify
// Standalone JavaScript file for injection into any Shopify store

(function() {
  'use strict';

  // Default configuration (can be overridden)
  const DEFAULT_CONFIG = {
    apiEndpoint: 'http://localhost:3000/api/track',
    debug: false,
    sessionKey: 'shopify_engagement_session'
  };

  // Merge with custom config if provided
  const CONFIG = Object.assign({}, DEFAULT_CONFIG, window.engagementConfig || {});
  
  class ShopifyEngagementTracker {
    constructor() {
      this.sessionId = this.getOrCreateSession();
      this.startTime = Date.now();
      this.pageStartTime = Date.now();
      this.isActive = true;
      this.currentPage = this.detectCurrentPageType();
      this.timeOnPageTimer = null;
      
      if (CONFIG.debug) {
        console.log('🛍️ Shopify Engagement Tracker initialized');
        console.log('📄 Page:', this.currentPage);
        console.log('🔗 Backend:', CONFIG.apiEndpoint);
      }
      
      this.init();
      this.startTimeTracking();
    }

    init() {
      this.injectStyles();
      this.trackInitialPageView();
      this.setupShopifyEvents();
      this.setupGeneralEvents();
      this.setupNavigationTracking();
    }

    // Auto-detect current page type from URL and DOM
    detectCurrentPageType() {
      const url = location.href;
      const path = location.pathname;
      
      if (path.includes('/products/')) return 'product';
      if (path.includes('/collections/')) return 'collection';
      if (path.includes('/cart')) return 'cart';
      if (path.includes('/checkout')) return 'checkout';
      if (path.includes('/account')) return 'account';
      if (path.includes('/search')) return 'search';
      if (path === '/' || path.includes('/pages/')) return 'page';
      
      // Try to detect from DOM
      if (document.querySelector('.product-single, .product-details, [data-product]')) return 'product';
      if (document.querySelector('.collection, .category, [data-collection]')) return 'collection';
      if (document.querySelector('.cart, [data-cart]')) return 'cart';
      
      return 'other';
    }

    // Auto-detect shop data from DOM
    getShopData() {
      return {
        name: document.querySelector('meta[property="og:site_name"]')?.content || 
              document.querySelector('title')?.textContent || 'Unknown Shop',
        domain: location.hostname,
        currency: this.detectCurrency()
      };
    }

    // Auto-detect currency
    detectCurrency() {
      const priceElements = document.querySelectorAll('.price, [class*="price"], [data-price]');
      for (let el of priceElements) {
        const text = el.textContent;
        if (text.includes('$')) return 'USD';
        if (text.includes('€')) return 'EUR';
        if (text.includes('£')) return 'GBP';
        if (text.includes('₪')) return 'ILS';
      }
      return 'USD'; // default
    }

    // Auto-detect customer status
    getCustomerData() {
      // Try to detect logged-in customer
      const customerLinks = document.querySelectorAll('a[href*="/account"], .customer-name, [data-customer]');
      const isLoggedIn = customerLinks.length > 0 && 
                        !document.querySelector('a[href*="/account/login"]');
      
      return {
        id: isLoggedIn ? 'logged_in_user' : null,
        status: isLoggedIn ? 'logged_in' : 'guest'
      };
    }

    startTimeTracking() {
      this.timeOnPageTimer = setInterval(() => {
        if (this.isActive && !document.hidden) {
          const timeOnCurrentPage = Date.now() - this.pageStartTime;
          this.trackEvent('time_on_page', {
            pageType: this.currentPage,
            timeSpent: Math.floor(timeOnCurrentPage / 1000),
            sessionTime: Math.floor((Date.now() - this.startTime) / 1000)
          });
        }
      }, 30000);
    }

    setupNavigationTracking() {
      // Track internal link clicks
      document.addEventListener('click', (e) => {
        const link = e.target.closest('a[href]');
        if (link && link.href) {
          const isInternalLink = link.href.includes(window.location.hostname) || 
                                 link.href.startsWith('/') || 
                                 !link.href.includes('://');
          
          if (isInternalLink) {
            const timeOnCurrentPage = Date.now() - this.pageStartTime;
            this.trackEvent('page_exit', {
              fromPage: this.currentPage,
              toUrl: link.href,
              timeOnPage: Math.floor(timeOnCurrentPage / 1000),
              linkText: link.textContent?.trim().substring(0, 50)
            });
          }
        }
      });

      // Track URL changes (SPA support)
      let lastUrl = location.href;
      const observer = new MutationObserver(() => {
        const currentUrl = location.href;
        if (currentUrl !== lastUrl) {
          this.handlePageChange(lastUrl, currentUrl);
          lastUrl = currentUrl;
        }
      });
      observer.observe(document, { subtree: true, childList: true });

      // Track browser navigation
      window.addEventListener('popstate', () => {
        this.handlePageChange();
      });

      // Track session end
      window.addEventListener('beforeunload', () => {
        const timeOnCurrentPage = Date.now() - this.pageStartTime;
        this.trackEvent('session_end', {
          finalPage: this.currentPage,
          totalTimeOnPage: Math.floor(timeOnCurrentPage / 1000),
          totalSessionTime: Math.floor((Date.now() - this.startTime) / 1000)
        });
      });
    }

    handlePageChange(fromUrl = '', toUrl = location.href) {
      const timeOnPreviousPage = Date.now() - this.pageStartTime;
      
      this.trackEvent('page_transition', {
        fromPage: this.currentPage,
        fromUrl: fromUrl,
        toUrl: toUrl,
        timeOnPage: Math.floor(timeOnPreviousPage / 1000)
      });

      this.pageStartTime = Date.now();
      this.currentPage = this.detectPageType(toUrl);
      
      this.trackEvent('page_view', {
        pageType: this.currentPage,
        url: toUrl,
        referrer: fromUrl || document.referrer
      });
    }

    detectPageType(url = location.href) {
      if (url.includes('/products/')) return 'product';
      if (url.includes('/collections/')) return 'collection';
      if (url.includes('/cart')) return 'cart';
      if (url.includes('/checkout')) return 'checkout';
      if (url.includes('/account')) return 'account';
      if (url.includes('/search')) return 'search';
      if (url === location.origin + '/' || url.includes('/pages/')) return 'page';
      return 'other';
    }

    trackInitialPageView() {
      this.trackEvent('page_view', {
        pageType: this.currentPage,
        url: location.href,
        shop: this.getShopData().name,
        customer: this.getCustomerData().status,
        referrer: document.referrer || 'direct'
      });
    }

    setupShopifyEvents() {
      // Track Shopify cart events
      document.addEventListener('cart:updated', (event) => {
        this.trackEvent('cart_updated', {
          itemCount: event.detail?.item_count || 0,
          totalPrice: event.detail?.total_price || 0,
          currency: this.getShopData().currency,
          pageType: this.currentPage
        });
      });

      // Track product forms (Add to Cart)
      document.addEventListener('submit', (e) => {
        const form = e.target;
        if (form.action && form.action.includes('/cart/add')) {
          const productId = form.querySelector('[name="id"]')?.value;
          const quantity = form.querySelector('[name="quantity"]')?.value || 1;
          
          this.trackEvent('add_to_cart', {
            productId: productId,
            quantity: parseInt(quantity),
            pageType: this.currentPage,
            method: 'product_form'
          });
        }
      });

      // Track variant selection
      document.addEventListener('change', (e) => {
        const target = e.target;
        if (target.closest('.product-form, [data-product-form]') && 
            (target.name === 'id' || target.dataset.variantId)) {
          this.trackEvent('variant_change', {
            variantId: target.value,
            pageType: this.currentPage
          });
        }

        // Track filter usage
        if (target.closest('.facets, .filter, [data-filter]')) {
          this.trackEvent('filter_used', {
            filterType: target.name || target.className,
            filterValue: target.value,
            pageType: this.currentPage
          });
        }
      });

      // Track wishlist clicks
      document.addEventListener('click', (e) => {
        if (e.target.closest('.wishlist, [data-wishlist], .btn-wishlist, [class*="wishlist"]')) {
          this.trackEvent('wishlist_click', {
            pageType: this.currentPage,
            productId: e.target.closest('[data-product-id]')?.dataset.productId
          });
        }
      });
    }

    setupGeneralEvents() {
      // Track clicks
      document.addEventListener('click', (e) => {
        const target = e.target.closest('a, button, [role="button"]');
        if (!target) return;

        const action = this.categorizeClick(target);
        if (action) {
          this.trackEvent('click', {
            action: action,
            text: target.textContent?.trim().substring(0, 30),
            href: target.href,
            pageType: this.currentPage
          });
        }
      });

      // Enhanced scroll tracking
      let maxScroll = 0;
      let scrollTimer;
      const scrollMilestones = [25, 50, 75, 90];
      const reachedMilestones = new Set();
      
      window.addEventListener('scroll', () => {
        if (!this.isActive) return;
        
        const scrollPercent = Math.round(
          (window.scrollY / (document.body.scrollHeight - window.innerHeight)) * 100
        );
        
        maxScroll = Math.max(maxScroll, scrollPercent);
        
        // Track scroll milestones
        scrollMilestones.forEach(milestone => {
          if (scrollPercent >= milestone && !reachedMilestones.has(milestone)) {
            reachedMilestones.add(milestone);
            this.trackEvent('scroll_milestone', {
              milestone: milestone,
              pageType: this.currentPage
            });
          }
        });
        
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
          if (maxScroll > 75) {
            this.trackEvent('deep_scroll', {
              maxScroll: maxScroll,
              pageType: this.currentPage
            });
          }
        }, 2000);
      });

      // Track page visibility changes
      document.addEventListener('visibilitychange', () => {
        this.isActive = !document.hidden;
        
        if (document.hidden) {
          const timeOnCurrentPage = Date.now() - this.pageStartTime;
          this.trackEvent('page_blur', {
            pageType: this.currentPage,
            timeOnPage: Math.floor(timeOnCurrentPage / 1000)
          });
        } else {
          this.pageStartTime = Date.now();
          this.trackEvent('page_focus', {
            pageType: this.currentPage
          });
        }
      });
    }

    categorizeClick(element) {
      const text = element.textContent?.toLowerCase() || '';
      const classes = element.className?.toLowerCase() || '';
      const href = element.href?.toLowerCase() || '';
      
      // E-commerce specific patterns
      if (text.includes('add to cart') || classes.includes('add-to-cart') || classes.includes('btn-product-form')) return 'add_to_cart';
      if (text.includes('buy now') || text.includes('buy it now') || classes.includes('shopify-payment-button')) return 'buy_now';
      if (href.includes('/cart') || text.includes('cart') || classes.includes('cart')) return 'view_cart';
      if (href.includes('/checkout') || text.includes('checkout')) return 'checkout';
      if (href.includes('/products/') || classes.includes('product')) return 'view_product';
      if (href.includes('/collections/') || classes.includes('collection')) return 'view_collection';
      if (classes.includes('wishlist') || text.includes('wishlist')) return 'wishlist';
      
      // Additional categories
      if (classes.includes('filter') || text.includes('filter') || element.closest('.facets')) return 'filter';
      if (text.includes('search') || classes.includes('search')) return 'search';
      if (text.includes('menu') || classes.includes('menu') || classes.includes('nav')) return 'navigation';
      if (text.includes('sort') || classes.includes('sort')) return 'sort';
      if (href.includes('mailto:') || text.includes('contact')) return 'contact';
      if (classes.includes('social') || href.includes('facebook') || href.includes('instagram')) return 'social';
      
      return 'generic';
    }

    async trackEvent(eventType, data = {}) {
      try {
        const eventData = {
          sessionId: this.sessionId,
          event: {
            type: eventType,
            ...data,
            timestamp: Date.now(),
            userAgent: navigator.userAgent,
            pageUrl: location.href
          }
        };

        if (CONFIG.debug) {
          console.log('📊 Tracking:', eventType, data);
        }

        const response = await fetch(CONFIG.apiEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(eventData)
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();

        // Show engagement message if suggested
        if (result.message && result.message.show) {
          this.showEngagementModal(result.message);
        }

        return result;

      } catch (error) {
        if (CONFIG.debug) {
          console.log('❌ Tracking error:', error);
        }
        
        // Fallback demo message for testing
        if (eventType === 'add_to_cart' && Math.random() < 0.1) {
          this.showDemoMessage();
        }
      }
    }

    showDemoMessage() {
      const demoMessages = [
        {
          show: true,
          content: "Great choice! Complete your purchase in the next 10 minutes for free shipping.",
          type: 'urgency',
          reason: 'Demo message - cart activity detected'
        },
        {
          show: true,
          content: "Love what you see? Get 10% off your first order with code WELCOME10!",
          type: 'discount',
          reason: 'Demo message - new visitor engagement'
        }
      ];
      
      const message = demoMessages[Math.floor(Math.random() * demoMessages.length)];
      this.showEngagementModal(message);
    }

    showEngagementModal(message) {
      if (document.querySelector('.engagement-modal')) return;

      const modal = this.createModal(message);
      document.body.appendChild(modal);
      
      requestAnimationFrame(() => {
        modal.classList.add('show');
      });

      setTimeout(() => {
        this.hideModal(modal);
      }, 8000);
    }

    createModal(message) {
      const modal = document.createElement('div');
      modal.className = 'engagement-modal';
      
      const icon = this.getIcon(message.type);
      const color = this.getColor(message.type);
      
      modal.innerHTML = `
        <div class="engagement-backdrop">
          <div class="engagement-content" style="border-left: 4px solid ${color}">
            <button class="engagement-close">×</button>
            <div class="engagement-header">
              <span style="color: ${color}; font-size: 20px; margin-right: 8px;">${icon}</span>
              <strong>${this.getTitle(message.type)}</strong>
            </div>
            <div class="engagement-message">${message.content}</div>
            <div class="engagement-actions">
              <button class="engagement-btn primary" onclick="this.closest('.engagement-modal').remove()">
                ${this.getActionText(message.type)}
              </button>
              <button class="engagement-btn secondary" onclick="this.closest('.engagement-modal').remove()">
                Maybe Later
              </button>
            </div>
            <div style="font-size: 11px; color: #999; margin-top: 10px;">
              ${message.reason || 'AI-powered engagement'}
            </div>
          </div>
        </div>
      `;

      modal.querySelector('.engagement-close').onclick = () => this.hideModal(modal);
      modal.querySelector('.engagement-backdrop').onclick = (e) => {
        if (e.target === e.currentTarget) this.hideModal(modal);
      };

      return modal;
    }

    hideModal(modal) {
      modal.classList.remove('show');
      setTimeout(() => modal.remove(), 300);
    }

    getIcon(type) {
      const icons = { discount: '🎁', urgency: '⏰', help: '💬', recommendation: '✨', welcome: '👋' };
      return icons[type] || '📢';
    }

    getColor(type) {
      const colors = { discount: '#e74c3c', urgency: '#f39c12', help: '#3498db', recommendation: '#9b59b6', welcome: '#2ecc71' };
      return colors[type] || '#34495e';
    }

    getTitle(type) {
      const titles = { discount: 'Special Offer', urgency: 'Limited Time', help: 'Need Help?', recommendation: 'Recommended', welcome: 'Welcome!' };
      return titles[type] || 'Hey There!';
    }

    getActionText(type) {
      const texts = { discount: 'Get Discount', urgency: 'Act Now', help: 'Get Help', recommendation: 'Learn More', welcome: 'Get Started' };
      return texts[type] || 'Continue';
    }

    injectStyles() {
      if (document.querySelector('#engagement-styles')) return;

      const styles = document.createElement('style');
      styles.id = 'engagement-styles';
      styles.textContent = `
        .engagement-modal{position:fixed;top:0;left:0;width:100%;height:100%;z-index:10000;opacity:0;visibility:hidden;transition:all 0.3s ease}
        .engagement-modal.show{opacity:1;visibility:visible}
        .engagement-backdrop{position:absolute;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;padding:20px}
        .engagement-content{background:white;border-radius:12px;max-width:400px;width:100%;position:relative;box-shadow:0 20px 25px -5px rgba(0,0,0,0.1);transform:translateY(20px);transition:transform 0.3s ease;padding:25px}
        .engagement-modal.show .engagement-content{transform:translateY(0)}
        .engagement-close{position:absolute;top:15px;right:15px;background:none;border:none;cursor:pointer;font-size:20px;color:#666}
        .engagement-header{display:flex;align-items:center;margin-bottom:15px;font-size:16px}
        .engagement-message{color:#666;line-height:1.5;margin-bottom:20px}
        .engagement-actions{display:flex;gap:10px}
        .engagement-btn{padding:10px 20px;border:none;border-radius:6px;cursor:pointer;font-size:14px;flex:1}
        .engagement-btn.primary{background:#007cba;color:white}
        .engagement-btn.secondary{background:#f5f5f5;color:#666}
        @media (max-width:480px){.engagement-content{margin:20px;padding:20px}}
      `;
      
      document.head.appendChild(styles);
    }

    getOrCreateSession() {
      let sessionId = localStorage.getItem(CONFIG.sessionKey);
      if (!sessionId) {
        sessionId = 'shopify_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem(CONFIG.sessionKey, sessionId);
      }
      return sessionId;
    }

    destroy() {
      if (this.timeOnPageTimer) {
        clearInterval(this.timeOnPageTimer);
      }
    }
  }

  // Auto-initialize when script loads
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.shopifyEngagementTracker = new ShopifyEngagementTracker();
    });
  } else {
    window.shopifyEngagementTracker = new ShopifyEngagementTracker();
  }

  // Global access
  window.ShopifyEngagementTracker = ShopifyEngagementTracker;

})();