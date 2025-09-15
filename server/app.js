const express = require('express');
const cors = require('cors');
const OpenAI = require('openai');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize OpenAI (only if API key is provided)
let openai = null;
if (process.env.OPENAI_API_KEY) {
    openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
    });
    console.log('🤖 OpenAI initialized successfully');
} else {
    console.log('⚠️ No OpenAI API key found. AI features will be disabled.');
}

// Middleware
app.use(cors());
app.use(express.json());

// Simple in-memory storage for sessions
const sessions = new Map();

// Enhanced session class
class UserSession {
    constructor(sessionId) {
        this.sessionId = sessionId;
        this.events = [];
        this.startTime = Date.now();
        this.lastActivity = Date.now();
        this.cartItems = 0;
        this.currentPage = '';
        this.pageViews = new Set();
        this.totalTimeOnSite = 0;
        this.lastAnalysisTime = 0;
    }

    addEvent(event) {
        this.events.push({
            ...event,
            timestamp: Date.now(),
        });
        this.lastActivity = Date.now();
        this.updateSessionStats(event);
        console.log(`📊 Session ${this.sessionId}: ${event.type} on ${event.page || 'unknown'}`);
    }

    updateSessionStats(event) {
        switch (event.type) {
            case 'page_view':
                this.currentPage = event.page || 'unknown';
                this.pageViews.add(this.currentPage);
                break;
            case 'add_to_cart':
                this.cartItems += event.quantity || 1;
                break;
            case 'remove_from_cart':
                this.cartItems = Math.max(0, this.cartItems - (event.quantity || 1));
                break;
            case 'time_on_page':
                this.totalTimeOnSite += event.duration || 0;
                break;
        }
    }

    getSessionData() {
        const now = Date.now();
        return {
            sessionId: this.sessionId,
            events: this.events.slice(-10), // Last 10 events for AI analysis
            currentPage: this.currentPage,
            cartItems: this.cartItems,
            timeOnSite: Math.floor((now - this.startTime) / 1000),
            totalTimeOnSite: Math.floor(this.totalTimeOnSite / 1000),
            pageViewCount: this.pageViews.size,
            uniquePagesVisited: Array.from(this.pageViews),
            lastActivity: this.lastActivity,
            timeSinceLastAnalysis: Math.floor((now - this.lastAnalysisTime) / 1000)
        };
    }

    markAnalyzed() {
        this.lastAnalysisTime = Date.now();
    }
}

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        sessions: sessions.size,
        aiEnabled: !!openai
    });
});

// Track events endpoint
app.post('/api/track', async (req, res) => {
    console.log("trackkk")
    try {
        const { sessionId, event } = req.body;

        if (!sessionId || !event) {
            return res.status(400).json({ error: 'Missing sessionId or event' });
        }

        // Get or create session
        let session = sessions.get(sessionId);
        if (!session) {
            session = new UserSession(sessionId);
            sessions.set(sessionId, session);
            console.log(`✨ Created new session: ${sessionId}`);
        }

        // Add event to session
        session.addEvent(event);

        // Check if we should analyze this session with AI
        let message = null;
        if (shouldAnalyzeSession(session)) {
            console.log(`🤖 Analyzing session ${sessionId} with AI...`);
            message = await analyzeSessionWithAI(session);
            session.markAnalyzed();
        }

        res.json({
            success: true,
            message: message,
            sessionStats: session.getSessionData()
        });

    } catch (error) {
        console.error('❌ Error tracking event:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get session data endpoint
app.get('/api/session/:sessionId', (req, res) => {
    try {
        const { sessionId } = req.params;
        const session = sessions.get(sessionId);

        if (!session) {
            return res.status(404).json({ error: 'Session not found' });
        }

        res.json({
            ...session.getSessionData(),
            allEvents: session.events
        });
    } catch (error) {
        console.error('❌ Error getting session:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Manual analysis endpoint for testing
app.post('/api/analyze/:sessionId', async (req, res) => {
    try {
        const { sessionId } = req.params;
        const session = sessions.get(sessionId);

        if (!session) {
            return res.status(404).json({ error: 'Session not found' });
        }

        console.log(`🔍 Manual analysis requested for session ${sessionId}`);
        const message = await analyzeSessionWithAI(session);
        session.markAnalyzed();

        res.json({
            success: true,
            message: message,
            sessionData: session.getSessionData()
        });

    } catch (error) {
        console.error('❌ Error in manual analysis:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Helper function to determine if we should analyze the session
function shouldAnalyzeSession(session) {
    const sessionData = session.getSessionData();

    // Don't analyze too frequently (wait at least 30 seconds between analyses)
    if (sessionData.timeSinceLastAnalysis < 30) {
        return false;
    }

    // Trigger analysis based on conditions
    const triggers = [
        // User has been on site for more than 60 seconds
        sessionData.timeOnSite > 60,
        // User added items to cart
        sessionData.cartItems > 0,
        // User viewed multiple pages
        sessionData.pageViewCount > 2,
        // User on product page for a while
        sessionData.currentPage === 'product' && sessionData.timeOnSite > 30,
        // Random trigger for testing (10% chance)
        // Math.random() < 0.1
    ];

    const shouldAnalyze = triggers.some(trigger => trigger);

    if (shouldAnalyze) {
        console.log(`🎯 Analysis triggered for session ${session.sessionId}:`, {
            timeOnSite: sessionData.timeOnSite,
            cartItems: sessionData.cartItems,
            pageViews: sessionData.pageViewCount,
            currentPage: sessionData.currentPage
        });
    }

    return shouldAnalyze;
}

// AI Analysis function
async function analyzeSessionWithAI(session) {
    try {
        if (!openai) {
            console.log('⚠️ OpenAI not available, returning mock message');
            return createMockMessage(session);
        }
        console.log('🤖 Preparing AI prompt...');
        const sessionData = session.getSessionData();
        // console.log('sessionData for AI:', sessionData);

        const prompt = `
You are an expert e-commerce engagement specialist analyzing user behavior on a Shopify store.

Session Data:
${JSON.stringify(sessionData, null, 2)}

Analyze this user's behavior and decide if showing a personalized message would increase engagement and conversions.

Consider:
- Time spent on site and current behavior patterns
- Cart status and product browsing history
- User journey stage and potential intent
- Avoid being spammy or intrusive

Respond with a JSON object only:
{
  "shouldShow": boolean,
  "message": "short engaging message (max 40 words)" or null,
  "messageType": "discount|urgency|help|recommendation|welcome" or null,
  "reason": "brief explanation why this message was chosen"
}

Be helpful and relevant, not pushy!
`;
        // console.log('🤖 AI Prompt:', prompt)

        const completion = await openai.chat.completions.create({
          model: "gpt-4.1-mini",
          messages: [
            {
              role: "system",
              content: "You are a helpful e-commerce engagement assistant. Respond only with valid JSON."
            },
            {
              role: "user",
              content: prompt
            }
          ],
          temperature: 0.7,
          max_tokens: 200
        });

        const response = completion.choices[0].message.content.trim();
        // console.log('🤖 AI Response:', response);

        // response = `{
        //     "shouldShow": true,
        //     "message": "You’ve added a great item to your cart! Need any help or want a quick tip before checkout?",
        //     "messageType": "help",
        //     "reason": "User added an item to cart and interacted with help modal, indicating interest but no checkout yet; a gentle help offer can increase engagement without being intrusive."
        // }`


        try {
            const analysisResult = JSON.parse(response);

            if (analysisResult.shouldShow && analysisResult.message) {
                console.log(`💬 AI suggests showing message: "${analysisResult.message}"`);
                return {
                    show: true,
                    content: analysisResult.message,
                    type: analysisResult.messageType || 'general',
                    reason: analysisResult.reason || 'AI recommendation'
                };
            } else {
                console.log('🤖 AI decided not to show message');
                return null;
            }
        } catch (parseError) {
            console.error('❌ Failed to parse AI response:', parseError);
            console.log('Raw response:', response);
            return null;
        }

    } catch (error) {
        console.error('❌ Error in AI analysis:', error);
        return createMockMessage(session);
    }
}

// Mock message for when AI is not available
function createMockMessage(session) {
    const sessionData = session.getSessionData();

    // Simple rule-based mock messages
    if (sessionData.cartItems > 0 && sessionData.currentPage !== 'checkout') {
        return {
            show: true,
            content: "Don't forget to complete your purchase! Your items are waiting.",
            type: 'urgency',
            reason: 'Cart abandonment prevention (mock)'
        };
    }

    if (sessionData.timeOnSite > 120 && sessionData.cartItems === 0) {
        return {
            show: true,
            content: "Still browsing? Get 10% off your first purchase!",
            type: 'discount',
            reason: 'Extended browsing without purchase (mock)'
        };
    }

    return null;
}

// Clean up old sessions (run every hour)
const ONE_HOUR = 60 * 60 * 1000;
setInterval(() => {
    const now = Date.now();
    let cleaned = 0;

    for (const [sessionId, session] of sessions.entries()) {
        if (now - session.lastActivity > ONE_HOUR) {
            sessions.delete(sessionId);
            cleaned++;
        }
    }

    if (cleaned > 0) {
        console.log(`🧹 Cleaned up ${cleaned} old sessions`);
    }
}, ONE_HOUR);

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Engagement Service running on port ${PORT}`);
    console.log(`📊 Health check: http://localhost:${PORT}/health`);
    console.log(`🤖 AI Features: ${openai ? 'Enabled' : 'Disabled (add OPENAI_API_KEY to .env)'}`);
});

module.exports = app;