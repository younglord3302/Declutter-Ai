import { GoogleGenAI } from "@google/genai";
import { AnalysisResult, ChatMessage } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Using gemini-3-pro-preview as requested for complex tasks and image understanding
const MODEL_NAME = 'gemini-3-pro-preview';

/**
 * Converts a File object to a Base64 string.
 */
export const fileToGenerativePart = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      // Remove the data URL prefix (e.g., "data:image/jpeg;base64,")
      const base64Data = base64String.split(',')[1];
      resolve(base64Data);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

/**
 * Analyzes the room image to provide decluttering suggestions.
 */
export const analyzeRoomImage = async (base64Image: string): Promise<AnalysisResult> => {
  const prompt = `
    You are a professional interior organizer and decluttering expert. 
    Analyze this image of a room. 
    Provide a structured response in JSON format with the following fields:
    - title: A short, catchy title for the room transformation (e.g., "Chaotic Home Office to Zen Workspace").
    - summary: A brief 2-sentence assessment of the current state.
    - actionItems: An array of 3-5 concrete, actionable steps to declutter this specific space.
    - storageSuggestions: An array of 2-3 specific storage solutions or furniture ideas that would help this specific room.
    
    Do not include Markdown formatting in the JSON output, just raw JSON.
  `;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: {
        parts: [
          { inlineData: { mimeType: 'image/jpeg', data: base64Image } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json"
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response text from Gemini");

    return JSON.parse(text) as AnalysisResult;
  } catch (error) {
    console.error("Error analyzing room:", error);
    throw error;
  }
};

/**
 * Sends a chat message with the image context.
 */
export const sendChatWithImage = async (
  history: ChatMessage[], 
  newMessage: string, 
  base64Image: string
): Promise<string> => {
  
  const systemInstruction = "You are a friendly, encouraging home organization assistant. The user is asking questions about a photo of their room they just uploaded. Use the visual context to answer specific questions about where to put things, how to organize, or design advice. Keep answers concise and helpful.";

  // Construct the conversation history for the API
  // We need to inject the image into the context. 
  // For a stateless feel with history, we can send the image + history in the contents.
  // Ideally, we start a chat session, but since we are mixing image + text heavily, 
  // we will construct the content array manually to ensure the image is "seen" with the request.
  
  const contents = [
    {
      role: 'user',
      parts: [
        { inlineData: { mimeType: 'image/jpeg', data: base64Image } },
        { text: "This is the room we are discussing. I will ask questions about it." }
      ]
    },
    {
      role: 'model',
      parts: [{ text: "Understood. I see the room. How can I help you organize it?" }]
    }
  ];

  // Append history (excluding the very new message which we add next)
  history.forEach(msg => {
    contents.push({
      role: msg.role,
      parts: [{ text: msg.text }]
    });
  });

  // Add the new message
  contents.push({
    role: 'user',
    parts: [{ text: newMessage }]
  });

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
      }
    });

    return response.text || "I'm sorry, I couldn't generate a response.";
  } catch (error) {
    console.error("Chat error:", error);
    return "Sorry, I had trouble connecting to the organization assistant.";
  }
};
