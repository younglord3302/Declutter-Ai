import React, { useState, useRef, useEffect } from 'react';
import { AppState, AnalysisResult, ChatMessage } from './types';
import { fileToGenerativePart, analyzeRoomImage, sendChatWithImage } from './services/geminiService';
import { UploadIcon, SparklesIcon, ChatIcon, SendIcon, CheckCircleIcon, SunIcon, MoonIcon, ShareIcon, SaveIcon, ThumbUpIcon, ThumbDownIcon } from './components/Icons';

function App() {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [isAnalysisLoading, setIsAnalysisLoading] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isSharedMode, setIsSharedMode] = useState(false);
  
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Handle Dark Mode
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Handle Shared Link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareData = params.get('share');
    if (shareData) {
      try {
        // Safe decode for UTF-8 strings
        const jsonString = decodeURIComponent(escape(atob(shareData)));
        const result = JSON.parse(jsonString) as AnalysisResult;
        setAnalysis(result);
        setAppState(AppState.RESULTS);
        setIsSharedMode(true);
      } catch (error) {
        console.error("Failed to parse share data", error);
        alert("Invalid or expired share link.");
      }
    }
  }, []);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const file = event.target.files[0];
      setImageFile(file);
      
      const objectUrl = URL.createObjectURL(file);
      setImagePreviewUrl(objectUrl);
      
      try {
        const base64 = await fileToGenerativePart(file);
        setImageBase64(base64);
        setAppState(AppState.IDLE); // Reset state if new image
        setAnalysis(null);
        setChatHistory([]);
        setIsSharedMode(false);
      } catch (error) {
        console.error("Error processing file:", error);
      }
    }
  };

  const handleAnalyze = async () => {
    if (!imageBase64) return;
    
    setIsAnalysisLoading(true);
    setAppState(AppState.ANALYZING);
    
    try {
      const result = await analyzeRoomImage(imageBase64);
      setAnalysis(result);
      setAppState(AppState.RESULTS);
    } catch (error) {
      console.error("Analysis failed:", error);
      alert("Failed to analyze image. Please try again.");
      setAppState(AppState.IDLE);
    } finally {
      setIsAnalysisLoading(false);
    }
  };

  const handleShare = () => {
    if (!analysis) return;
    try {
      // Safe encode for UTF-8 strings
      const jsonString = JSON.stringify(analysis);
      const b64 = btoa(unescape(encodeURIComponent(jsonString)));
      const url = `${window.location.origin}${window.location.pathname}?share=${b64}`;
      
      navigator.clipboard.writeText(url).then(() => {
        alert("Shareable link copied to clipboard!");
      });
    } catch (error) {
      console.error("Share generation failed", error);
      alert("Could not generate share link.");
    }
  };

  const handleSaveAnalysis = () => {
    if (!analysis) return;
    try {
      const savedItem = {
        ...analysis,
        savedAt: new Date().toISOString(),
        id: Date.now().toString()
      };
      
      const existingSaves = JSON.parse(localStorage.getItem('declutter_ai_saves') || '[]');
      // Avoid duplicates if title is same and saved recently, but simple append is safer for now
      localStorage.setItem('declutter_ai_saves', JSON.stringify([...existingSaves, savedItem]));
      
      alert('Analysis saved to your local storage!');
    } catch (error) {
      console.error("Save failed:", error);
      alert("Failed to save analysis.");
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatInput.trim() || !imageBase64) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: chatInput,
      timestamp: new Date()
    };

    setChatHistory(prev => [...prev, userMsg]);
    setChatInput('');
    setIsChatLoading(true);

    try {
      // Pass the current history WITHOUT the new message
      const responseText = await sendChatWithImage(chatHistory, userMsg.text, imageBase64);
      
      const botMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: responseText,
        timestamp: new Date()
      };
      
      setChatHistory(prev => [...prev, botMsg]);
    } catch (error) {
      console.error("Chat failed:", error);
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleFeedback = (messageId: string, type: 'up' | 'down') => {
    setChatHistory(prev => prev.map(msg => {
      if (msg.id === messageId) {
        const newFeedback = msg.feedback === type ? undefined : type;
        // In a real app, you would send this feedback to a backend
        console.log(`Feedback for ${messageId}: ${newFeedback}`);
        return { ...msg, feedback: newFeedback };
      }
      return msg;
    }));
  };

  const resetApp = () => {
    window.location.href = window.location.pathname; // Clear params and reload
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-sans selection:bg-teal-100 selection:text-teal-900 transition-colors duration-300">
      
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors duration-300">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-teal-600 p-2 rounded-lg">
              <SparklesIcon className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-teal-700 to-teal-500 dark:from-teal-400 dark:to-teal-200 bg-clip-text text-transparent">
              DeclutterAI
            </h1>
          </div>
          <nav className="flex items-center gap-4">
             <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2 rounded-full text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle Dark Mode"
            >
              {isDarkMode ? <SunIcon className="w-5 h-5" /> : <MoonIcon className="w-5 h-5" />}
            </button>
            
            {analysis && (
              <button 
                onClick={handleSaveAnalysis}
                className="flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition-colors px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <SaveIcon className="w-4 h-4" />
                Save
              </button>
            )}

            <button 
              onClick={resetApp}
              className="text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
            >
              New Scan
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        
        {/* State: Upload / Idle */}
        {!analysis && !isAnalysisLoading && (
          <div className="flex flex-col items-center justify-center min-h-[60vh] animate-fade-in-up">
            <div className="text-center max-w-2xl mb-10">
              <h2 className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl mb-4">
                Transform your space with AI
              </h2>
              <p className="text-lg text-slate-600 dark:text-slate-400">
                Upload a photo of your messy room. We'll identify clutter hotspots and give you a personalized action plan.
              </p>
            </div>

            <div className="w-full max-w-lg">
              <label 
                htmlFor="file-upload" 
                className={`
                  relative flex flex-col items-center justify-center w-full h-64 border-2 border-dashed rounded-3xl cursor-pointer 
                  transition-all duration-300 ease-in-out
                  ${imagePreviewUrl 
                    ? 'border-teal-500 bg-slate-50 dark:bg-slate-800' 
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-teal-400 dark:hover:border-teal-500'
                  }
                `}
              >
                {imagePreviewUrl ? (
                  <img 
                    src={imagePreviewUrl} 
                    alt="Preview" 
                    className="absolute inset-0 w-full h-full object-cover rounded-3xl opacity-80"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center pt-5 pb-6">
                    <div className="bg-teal-50 dark:bg-slate-700 p-4 rounded-full mb-4">
                      <UploadIcon className="w-8 h-8 text-teal-600 dark:text-teal-400" />
                    </div>
                    <p className="mb-2 text-sm text-slate-700 dark:text-slate-300 font-semibold">Click to upload photo</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">PNG, JPG up to 10MB</p>
                  </div>
                )}
                <input 
                  id="file-upload" 
                  type="file" 
                  className="hidden" 
                  accept="image/*" 
                  onChange={handleFileChange} 
                />
              </label>

              {imageFile && (
                <button
                  onClick={handleAnalyze}
                  className="mt-6 w-full py-4 px-6 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl shadow-lg shadow-teal-600/20 transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  <SparklesIcon className="w-5 h-5" />
                  Analyze Room
                </button>
              )}
            </div>
          </div>
        )}

        {/* State: Analyzing */}
        {isAnalysisLoading && (
          <div className="flex flex-col items-center justify-center min-h-[60vh]">
            <div className="relative">
              <div className="w-24 h-24 border-4 border-slate-200 dark:border-slate-700 border-t-teal-600 dark:border-t-teal-500 rounded-full animate-spin"></div>
              <div className="absolute inset-0 flex items-center justify-center">
                <SparklesIcon className="w-8 h-8 text-teal-600 dark:text-teal-500 animate-pulse" />
              </div>
            </div>
            <h3 className="mt-8 text-xl font-semibold text-slate-800 dark:text-slate-200">Analyzing your space...</h3>
            <p className="text-slate-500 dark:text-slate-400 mt-2">Identifying clutter and storage opportunities.</p>
          </div>
        )}

        {/* State: Results & Chat */}
        {analysis && !isAnalysisLoading && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 h-[calc(100vh-8rem)]">
            
            {/* Left Column: Analysis Results (Scrollable) */}
            <div className="lg:col-span-7 overflow-y-auto pr-2 custom-scrollbar pb-20">
              {/* Image Banner */}
              <div className="relative h-64 md:h-80 w-full rounded-3xl overflow-hidden mb-8 shadow-md group bg-slate-200 dark:bg-slate-800">
                {imagePreviewUrl ? (
                  <img 
                    src={imagePreviewUrl} 
                    alt="Room" 
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" 
                  />
                ) : (
                   <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-teal-500/20 to-slate-500/20">
                      <p className="text-slate-500 dark:text-slate-400 font-medium">Image not available in shared view</p>
                   </div>
                )}
                
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end p-8 justify-between">
                  <h2 className="text-white text-2xl md:text-3xl font-bold pr-4">{analysis.title}</h2>
                  <div className="flex items-center gap-2">
                    <button 
                        onClick={handleSaveAnalysis}
                        className="sm:hidden flex items-center gap-2 bg-white/20 hover:bg-white/30 backdrop-blur-md text-white px-3 py-2 rounded-lg text-sm font-medium transition-colors border border-white/20"
                        title="Save to local storage"
                    >
                        <SaveIcon className="w-4 h-4" />
                    </button>
                    <button 
                        onClick={handleShare}
                        className="flex-shrink-0 flex items-center gap-2 bg-white/20 hover:bg-white/30 backdrop-blur-md text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors border border-white/20"
                    >
                        <ShareIcon className="w-4 h-4" />
                        Share
                    </button>
                  </div>
                </div>
              </div>

              {/* Summary Card */}
              <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 mb-6 transition-colors duration-300">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-3 flex items-center gap-2">
                  <span className="w-2 h-8 bg-teal-500 rounded-full"></span>
                  Overview
                </h3>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{analysis.summary}</p>
              </div>

              {/* Action Items */}
              <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 mb-6 transition-colors duration-300">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-4">Decluttering Plan</h3>
                <div className="space-y-4">
                  {analysis.actionItems.map((item, idx) => (
                    <div key={idx} className="flex gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-700/50 border border-slate-100 dark:border-slate-700/50 transition-colors duration-300">
                      <div className="flex-shrink-0 w-8 h-8 bg-white dark:bg-slate-700 rounded-full flex items-center justify-center font-bold text-teal-600 dark:text-teal-400 shadow-sm border border-slate-100 dark:border-slate-600">
                        {idx + 1}
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 pt-1">{item}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Storage Suggestions */}
              <div className="bg-gradient-to-br from-teal-50 to-white dark:from-slate-800 dark:to-slate-800 p-6 rounded-2xl shadow-sm border border-teal-100 dark:border-slate-700 mb-6 transition-colors duration-300">
                <h3 className="text-lg font-bold text-teal-900 dark:text-teal-100 mb-4 flex items-center gap-2">
                  <CheckCircleIcon className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                  Storage Ideas
                </h3>
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {analysis.storageSuggestions.map((item, idx) => (
                    <li key={idx} className="bg-white dark:bg-slate-700 p-4 rounded-xl border border-teal-100 dark:border-slate-600 shadow-sm text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors duration-300">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Right Column: AI Chat (Sticky) */}
            <div className="lg:col-span-5 lg:h-full flex flex-col bg-white dark:bg-slate-800 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-700 overflow-hidden relative transition-colors duration-300">
              
              {/* Chat Header */}
              <div className="p-4 border-b border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center gap-3 transition-colors duration-300">
                <div className="p-2 bg-teal-100 dark:bg-teal-900/30 rounded-lg">
                  <ChatIcon className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-slate-100">Organizer Assistant</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isSharedMode ? 'Chat unavailable in shared view' : 'Ask about your room'}
                  </p>
                </div>
              </div>

              {/* Chat Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-6 bg-slate-50/50 dark:bg-slate-900/50 transition-colors duration-300">
                {chatHistory.length === 0 && !isSharedMode && (
                  <div className="text-center text-slate-400 dark:text-slate-500 mt-10 text-sm p-4">
                    <p>Ask me anything about your room!</p>
                    <p className="mt-2">"Where should I put the books?"</p>
                    <p className="mt-1">"What color bins should I buy?"</p>
                  </div>
                )}

                {isSharedMode && chatHistory.length === 0 && (
                   <div className="text-center text-slate-400 dark:text-slate-500 mt-10 text-sm p-4">
                    <p>Chat is only available when you upload your own photo.</p>
                  </div>
                )}
                
                {chatHistory.map((msg, idx) => (
                  <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div 
                      className={`
                        max-w-[85%] p-3 rounded-2xl text-sm leading-relaxed
                        ${msg.role === 'user' 
                          ? 'bg-teal-600 dark:bg-teal-700 text-white rounded-tr-none' 
                          : 'bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded-tl-none shadow-sm'
                        }
                      `}
                    >
                      {msg.text}
                    </div>
                    
                    {msg.role === 'model' && msg.id && (
                      <div className="flex gap-2 mt-1 ml-1">
                        <button 
                          onClick={() => handleFeedback(msg.id!, 'up')}
                          className={`p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors ${msg.feedback === 'up' ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'}`}
                          title="Helpful"
                        >
                          <ThumbUpIcon className="w-4 h-4" filled={msg.feedback === 'up'} />
                        </button>
                        <button 
                          onClick={() => handleFeedback(msg.id!, 'down')}
                          className={`p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors ${msg.feedback === 'down' ? 'text-red-500' : 'text-slate-400'}`}
                          title="Not helpful"
                        >
                          <ThumbDownIcon className="w-4 h-4" filled={msg.feedback === 'down'} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {isChatLoading && (
                  <div className="flex justify-start">
                    <div className="bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-4 py-3 rounded-2xl rounded-tl-none shadow-sm flex gap-1">
                      <div className="w-2 h-2 bg-teal-400 rounded-full animate-bounce"></div>
                      <div className="w-2 h-2 bg-teal-400 rounded-full animate-bounce delay-100"></div>
                      <div className="w-2 h-2 bg-teal-400 rounded-full animate-bounce delay-200"></div>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Chat Input */}
              <form onSubmit={handleSendMessage} className="p-4 bg-white dark:bg-slate-800 border-t border-slate-100 dark:border-slate-700 transition-colors duration-300">
                <div className="relative">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={isSharedMode ? "Chat unavailable in shared view" : "Ask a follow-up question..."}
                    disabled={isChatLoading || isSharedMode}
                    className="w-full pl-4 pr-12 py-3 bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white dark:focus:bg-slate-600 transition-all text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                  <button 
                    type="submit" 
                    disabled={!chatInput.trim() || isChatLoading || isSharedMode}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <SendIcon className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </div>

          </div>
        )}
      </main>
    </div>
  );
}

export default App;