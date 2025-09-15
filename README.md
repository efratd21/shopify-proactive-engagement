# Shopify Proactive Engagement System

A full-stack JavaScript system that tracks user behavior on Shopify stores and uses AI to determine the optimal time to display personalized engagement messages.

## Overview

This system consists of:
- **Frontend Tracker**: JavaScript snippet that monitors user interactions
- **Backend Service**: Node.js API that processes session data and uses OpenAI for intelligent message generation
- **AI Integration**: Uses OpenAI GPT to analyze user behavior and generate contextual messages

## Features

### User Behavior Tracking
- Page views (product, category, cart, checkout)
- Click interactions (Add to Cart, Wishlist, Filters, Navigation)
- Time spent on each page
- Scroll depth and milestones
- Cart interactions and product interest
- Session navigation patterns

### AI-Powered Message Generation
- Analyzes user behavior patterns in real-time
- Determines optimal timing for engagement
- Generates personalized messages based on user journey
- Prevents message fatigue with intelligent limiting

### Message Types
- **Discount**: Special offers and promotions
- **Urgency**: Time-sensitive actions (cart abandonment, limited stock)
- **Help**: Customer support and assistance
- **Recommendation**: Product suggestions
- **Social Proof**: Customer testimonials and reviews
- **Welcome**: First-time visitor engagement

## Project Structure

```
shopify-engagement-system/
├── frontend/
│   ├── shopify-engagement-tracker.js     # Main tracking script
│   └── injection-snippet.html            # Code to inject into Shopify
├── backend/
│   ├── app.js                            # Express.js backend
│   ├── package.json                      # Dependencies
│   └── .env.example                      # Environment variables template
└── README.md
```

## Setup Instructions

### Prerequisites
- Node.js 16+ installed
- OpenAI API key
- Shopify store (3-day free trial available)

### Backend Setup

1. **Clone and install dependencies**
   ```bash
   cd backend
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` and add your OpenAI API key:
   ```
   OPENAI_API_KEY=your_openai_api_key_here
   PORT=3000
   ```

3. **Start the backend server**
   ```bash
   npm start
   ```
   
   The server will run on `http://localhost:3000`

4. **Verify setup**
   Visit `http://localhost:3000/health` - you should see:
   ```json
   {
     "status": "healthy",
     "aiEnabled": true,
     "sessions": 0
   }
   ```

### Frontend Integration

#### Option 1: Direct Injection (For Demo)

1. Copy the entire content of `frontend/shopify-engagement-tracker.js`
2. Add to your Shopify theme:
   - Go to **Online Store → Themes → Actions → Edit Code**
   - Open `layout/theme.liquid`
   - Add before the closing `</head>` tag:

```html
<script>
  window.engagementConfig = {
    apiEndpoint: 'http://localhost:3000/api/track',
    debug: true
  };
</script>

<script>
// Paste the entire shopify-engagement-tracker.js content here
(function() {
  'use strict';
  // ... full tracker code ...
})();
</script>
```

#### Option 2: External Script (For Production)

```html
<script>
  window.engagementConfig = {
    apiEndpoint: 'https://your-backend-url.herokuapp.com/api/track',
    debug: false
  };
</script>
<script src="path/to/shopify-engagement-tracker.js" defer></script>
```

## Shopify Integration Steps

### Step 1: Upload JavaScript File
1. Log into your Shopify admin
2. Go to **Online Store → Themes**
3. Click **Actions → Edit Code** on your active theme
4. In the file explorer, locate the **Assets** folder
5. Click **Add a new asset**
6. Choose **Upload file**
7. Select `shopify-engagement-tracker.js` from your project
8. Click **Upload asset**

### Step 2: Add Configuration Code
1. In the theme editor, go to **Layout** folder
2. Click on `theme.liquid`
3. Locate the closing `</head>` tag
4. Copy the content from `injection-snippet.html`
5. Paste it just before the `</head>` tag
6. Update the `apiEndpoint` URL to point to your backend
7. Save the file

### Step 3: Test the Integration
1. Visit your store in a new incognito window
2. Open browser developer tools (F12)
3. Navigate around your store (view products, add to cart)
4. Check console for tracking messages like "Tracking: page_view"
5. After some interaction, wait for AI-generated popup messages

### Step 4: Monitor Backend
- Check `http://localhost:3000/health` for system status
- View console logs for session tracking and AI analysis
- Use `/api/session/:sessionId` to inspect specific sessions

## How AI Prompting Works

### Session Data Analysis
The system collects comprehensive user behavior data:

```json
{
  "sessionId": "shopify_1234567890_abc123",
  "timeOnSite": 145,
  "currentPage": "product",
  "cartItems": 1,
  "pageViewCount": 3,
  "clickCount": 8,
  "engagementScore": 25,
  "scrollMilestones": [25, 50, 75],
  "events": [...]
}
```

### AI Decision Process
1. **Trigger Evaluation**: System checks if user behavior warrants analysis
2. **Context Building**: Recent events and session data compiled
3. **AI Analysis**: OpenAI evaluates user journey and intent
4. **Message Generation**: AI creates contextual, non-intrusive message
5. **Delivery**: Frontend displays message with appropriate styling

### Trigger Conditions
- **Cart Abandonment Risk**: Items in cart, not on checkout page
- **Product Page Engagement**: Extended time + multiple interactions
- **High Engagement**: Strong activity signals without purchase
- **Browse Without Purchase**: Multiple pages, long session, empty cart
- **Deep Product Interest**: Extensive scrolling on product pages

### AI Prompt Structure
```
You are an expert e-commerce engagement specialist...

Session Data:
- Time on site: 145 seconds
- Current page: product
- Cart items: 1
- Engagement score: 25

Analyze this user's behavior and decide if showing a personalized message would increase engagement and conversions.

Respond with JSON:
{
  "shouldShow": boolean,
  "message": "short engaging message",
  "messageType": "discount|urgency|help|recommendation",
  "reason": "explanation"
}
```

## Required Environment Variables

### Backend (.env file)
```bash
# Required
OPENAI_API_KEY=sk-your-openai-api-key-here

# Optional
PORT=3000
NODE_ENV=development
```

### Frontend Configuration
```javascript
window.engagementConfig = {
  // Required: Your backend API endpoint
  apiEndpoint: 'http://localhost:3000/api/track',
  
  // Optional: Enable debug logging
  debug: true,
  
  // Optional: Custom session storage key
  sessionKey: 'shopify_engagement_session'
};
```

## API Endpoints

### POST /api/track
Tracks user events and returns AI-generated messages when appropriate.

**Request:**
```json
{
  "sessionId": "shopify_1234567890_abc123",
  "event": {
    "type": "add_to_cart",
    "productId": "12345",
    "quantity": 1,
    "pageType": "product"
  }
}
```

**Response:**
```json
{
  "success": true,
  "message": {
    "show": true,
    "content": "Great choice! Complete your purchase for free shipping.",
    "type": "urgency",
    "reason": "Cart abandonment prevention"
  },
  "trigger": "cart_abandonment_risk",
  "sessionStats": {...}
}
```

### GET /api/session/:sessionId
Retrieves complete session data for analysis.

### GET /health
System health check and status.

## Event Types Tracked

| Event Type | Description | Data Captured |
|------------|-------------|---------------|
| `page_view` | Page navigation | pageType, url, referrer |
| `click` | Button/link clicks | action, text, href |
| `add_to_cart` | Cart additions | productId, quantity |
| `time_on_page` | Time tracking | timeSpent, sessionTime |
| `scroll_milestone` | Scroll depth | milestone percentage |
| `variant_change` | Product variants | variantId |
| `filter_used` | Filter interactions | filterType, value |
| `wishlist_click` | Wishlist actions | productId |

## Production Deployment

### Backend Deployment (Heroku)
1. Create Heroku app: `heroku create your-app-name`
2. Set environment variables: `heroku config:set OPENAI_API_KEY=your_key`
3. Deploy: `git push heroku main`
4. Update frontend endpoint to Heroku URL

### Frontend Updates for Production
```javascript
window.engagementConfig = {
  apiEndpoint: 'https://your-app-name.herokuapp.com/api/track',
  debug: false
};
```

## Troubleshooting

### Common Issues

**No messages appearing:**
- Check browser console for tracking logs
- Verify backend is running (`/health` endpoint)
- Ensure CORS is enabled for your domain

**AI not working:**
- Verify OpenAI API key is set correctly
- Check backend logs for API errors
- Fallback mock messages should still appear

**Tracking not working:**
- Verify script loads without errors
- Check network tab for API calls
- Ensure `apiEndpoint` URL is correct

### Debug Mode
Enable debug logging in frontend:
```javascript
window.engagementConfig = {
  debug: true
};
```

This will show detailed console logs for all tracking events and system operations.

## Development Notes

- Built for 4-hour development timeframe
- Focus on core functionality over production optimization
- Uses in-memory session storage (resets on server restart)
- Designed for Shopify but adaptable to other e-commerce platforms

## License

This project is created for demonstration purposes. Adapt and modify as needed for your specific use case.