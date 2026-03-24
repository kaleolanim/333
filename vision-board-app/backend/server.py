from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, date
from bson import ObjectId

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ==================== Models ====================

class GoalCreate(BaseModel):
    title: str
    description: Optional[str] = ""
    deadline: Optional[str] = None
    status: str = "Not Started"  # Not Started, In Progress, Done

class Goal(BaseModel):
    id: str
    title: str
    description: Optional[str] = ""
    deadline: Optional[str] = None
    status: str
    created_at: datetime
    updated_at: datetime

class VisionImageCreate(BaseModel):
    image_data: str  # base64 encoded
    title: Optional[str] = ""

class VisionImage(BaseModel):
    id: str
    image_data: str
    title: Optional[str] = ""
    created_at: datetime

class Quote(BaseModel):
    id: str
    text: str
    author: str
    source: str

# ==================== Helper Functions ====================

def serialize_doc(doc):
    """Convert MongoDB document to JSON-serializable dict"""
    if doc and '_id' in doc:
        doc['id'] = str(doc['_id'])
        del doc['_id']
    return doc

# ==================== Routes ====================

@api_router.get("/")
async def root():
    return {"message": "Vision Board API"}

# ==================== Goals Routes ====================

@api_router.post("/goals", response_model=Goal)
async def create_goal(goal_input: GoalCreate):
    try:
        now = datetime.utcnow()
        goal_dict = goal_input.model_dump()
        goal_dict['created_at'] = now
        goal_dict['updated_at'] = now
        
        result = await db.goals.insert_one(goal_dict)
        goal_dict['id'] = str(result.inserted_id)
        
        return Goal(**goal_dict)
    except Exception as e:
        logger.error(f"Error creating goal: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/goals", response_model=List[Goal])
async def get_goals():
    try:
        goals = await db.goals.find().sort("created_at", -1).to_list(1000)
        return [Goal(**serialize_doc(goal)) for goal in goals]
    except Exception as e:
        logger.error(f"Error fetching goals: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.put("/goals/{goal_id}", response_model=Goal)
async def update_goal(goal_id: str, goal_input: GoalCreate):
    try:
        goal_dict = goal_input.model_dump()
        goal_dict['updated_at'] = datetime.utcnow()
        
        result = await db.goals.update_one(
            {"_id": ObjectId(goal_id)},
            {"$set": goal_dict}
        )
        
        if result.matched_count == 0:
            raise HTTPException(status_code=404, detail="Goal not found")
        
        updated_goal = await db.goals.find_one({"_id": ObjectId(goal_id)})
        return Goal(**serialize_doc(updated_goal))
    except Exception as e:
        logger.error(f"Error updating goal: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.delete("/goals/{goal_id}")
async def delete_goal(goal_id: str):
    try:
        result = await db.goals.delete_one({"_id": ObjectId(goal_id)})
        if result.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Goal not found")
        return {"message": "Goal deleted successfully"}
    except Exception as e:
        logger.error(f"Error deleting goal: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# ==================== Vision Images Routes ====================

@api_router.post("/vision", response_model=VisionImage)
async def create_vision_image(image_input: VisionImageCreate):
    try:
        now = datetime.utcnow()
        image_dict = image_input.model_dump()
        image_dict['created_at'] = now
        
        result = await db.vision_images.insert_one(image_dict)
        image_dict['id'] = str(result.inserted_id)
        
        return VisionImage(**image_dict)
    except Exception as e:
        logger.error(f"Error creating vision image: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/vision", response_model=List[VisionImage])
async def get_vision_images():
    try:
        images = await db.vision_images.find().sort("created_at", -1).to_list(1000)
        return [VisionImage(**serialize_doc(image)) for image in images]
    except Exception as e:
        logger.error(f"Error fetching vision images: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.delete("/vision/{image_id}")
async def delete_vision_image(image_id: str):
    try:
        result = await db.vision_images.delete_one({"_id": ObjectId(image_id)})
        if result.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Vision image not found")
        return {"message": "Vision image deleted successfully"}
    except Exception as e:
        logger.error(f"Error deleting vision image: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# ==================== Quotes Routes ====================

@api_router.get("/quotes/today", response_model=Quote)
async def get_today_quote():
    try:
        # Check if quotes collection is populated
        count = await db.quotes.count_documents({})
        if count == 0:
            # Populate with initial quotes
            await populate_quotes()
        
        # Get quote based on day of year for consistent daily rotation
        day_of_year = datetime.utcnow().timetuple().tm_yday
        total_quotes = await db.quotes.count_documents({})
        quote_index = day_of_year % total_quotes
        
        quote = await db.quotes.find().skip(quote_index).limit(1).to_list(1)
        if not quote:
            raise HTTPException(status_code=404, detail="No quotes found")
        
        return Quote(**serialize_doc(quote[0]))
    except Exception as e:
        logger.error(f"Error fetching today's quote: {e}")
        raise HTTPException(status_code=500, detail=str(e))

async def populate_quotes():
    """Populate the database with curated motivational quotes"""
    quotes = [
        # Zig Ziglar
        {"text": "You don't have to be great to start, but you have to start to be great.", "author": "Zig Ziglar", "source": "Motivational"},
        {"text": "Your attitude, not your aptitude, will determine your altitude.", "author": "Zig Ziglar", "source": "Motivational"},
        {"text": "People often say that motivation doesn't last. Well, neither does bathing—that's why we recommend it daily.", "author": "Zig Ziglar", "source": "Motivational"},
        
        # Biblical
        {"text": "I can do all things through Christ who strengthens me.", "author": "Philippians 4:13", "source": "Biblical"},
        {"text": "For I know the plans I have for you, declares the Lord, plans to prosper you and not to harm you, plans to give you hope and a future.", "author": "Jeremiah 29:11", "source": "Biblical"},
        {"text": "Trust in the Lord with all your heart and lean not on your own understanding.", "author": "Proverbs 3:5", "source": "Biblical"},
        {"text": "Be strong and courageous. Do not be afraid; do not be discouraged, for the Lord your God will be with you wherever you go.", "author": "Joshua 1:9", "source": "Biblical"},
        
        # Jim Rohn
        {"text": "You are the average of the five people you spend the most time with.", "author": "Jim Rohn", "source": "Motivational"},
        {"text": "Either you run the day or the day runs you.", "author": "Jim Rohn", "source": "Motivational"},
        {"text": "Success is nothing more than a few simple disciplines, practiced every day.", "author": "Jim Rohn", "source": "Motivational"},
        {"text": "Don't wish it were easier; wish you were better.", "author": "Jim Rohn", "source": "Motivational"},
        
        # Kanye West
        {"text": "Believe in your flyness, conquer your shyness.", "author": "Kanye West", "source": "Hip Hop"},
        {"text": "I feel like I'm too busy writing history to read it.", "author": "Kanye West", "source": "Hip Hop"},
        {"text": "The world is our office.", "author": "Kanye West", "source": "Hip Hop"},
        
        # Les Brown
        {"text": "Shoot for the moon. Even if you miss, you'll land among the stars.", "author": "Les Brown", "source": "Motivational"},
        {"text": "You don't have to be great to get started, but you have to get started to be great.", "author": "Les Brown", "source": "Motivational"},
        {"text": "Accept responsibility for your life. Know that it is you who will get you where you want to go, no one else.", "author": "Les Brown", "source": "Motivational"},
        
        # Earl Nightingale
        {"text": "We become what we think about most of the time.", "author": "Earl Nightingale", "source": "Philosophy"},
        {"text": "Success is the progressive realization of a worthy goal or ideal.", "author": "Earl Nightingale", "source": "Philosophy"},
        {"text": "Your world is a living expression of how you are using and have used your mind.", "author": "Earl Nightingale", "source": "Philosophy"},
        
        # Seneca (Stoic)
        {"text": "It is not that we have a short time to live, but that we waste a lot of it.", "author": "Seneca", "source": "Stoic"},
        {"text": "Luck is what happens when preparation meets opportunity.", "author": "Seneca", "source": "Stoic"},
        {"text": "We suffer more often in imagination than in reality.", "author": "Seneca", "source": "Stoic"},
        {"text": "No man was ever wise by chance.", "author": "Seneca", "source": "Stoic"},
        
        # Marcus Aurelius (Stoic)
        {"text": "The impediment to action advances action. What stands in the way becomes the way.", "author": "Marcus Aurelius", "source": "Stoic"},
        {"text": "You have power over your mind - not outside events. Realize this, and you will find strength.", "author": "Marcus Aurelius", "source": "Stoic"},
        {"text": "Waste no more time arguing about what a good man should be. Be one.", "author": "Marcus Aurelius", "source": "Stoic"},
        
        # Epictetus (Stoic)
        {"text": "It's not what happens to you, but how you react to it that matters.", "author": "Epictetus", "source": "Stoic"},
        {"text": "First say to yourself what you would be; and then do what you have to do.", "author": "Epictetus", "source": "Stoic"},
    ]
    
    await db.quotes.insert_many(quotes)
    logger.info(f"Populated {len(quotes)} quotes")

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
