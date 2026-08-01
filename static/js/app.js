// PDFChatbot PDF RAG & OCR Visual Intelligence Frontend Controller

const API_BASE = window.location.origin;


// DOM Element References
const apiKeyInput = document.getElementById('apiKeyInput');
const ocrModeSelect = document.getElementById('ocrModeSelect');
const dropzone = document.getElementById('dropzone');
const pdfFileInput = document.getElementById('pdfFileInput');
const uploadProgress = document.getElementById('uploadProgress');
const progressBar = document.getElementById('progressBar');
const uploadStatusText = document.getElementById('uploadStatusText');
const activeDocList = document.getElementById('activeDocList');
const docStatusBadge = document.getElementById('docStatusBadge');
const figureCount = document.getElementById('figureCount');
const figuresGallery = document.getElementById('figuresGallery');
const chatStream = document.getElementById('chatStream');
const chatForm = document.getElementById('chatForm');
const userInput = document.getElementById('userInput');
const voiceMicBtn = document.getElementById('voiceMicBtn');
const clearChatBtn = document.getElementById('clearChatBtn');
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const sidebarPanel = document.getElementById('sidebarPanel');

// Metric Elements
const statChunks = document.getElementById('statChunks');
const statFigures = document.getElementById('statFigures');
const statScanned = document.getElementById('statScanned');
const statOcr = document.getElementById('statOcr');
const inspectorContainer = document.getElementById('inspectorContainer');

// Tabs & Views
const tabChatBtn = document.getElementById('tabChatBtn');
const tabViewerBtn = document.getElementById('tabViewerBtn');
const tabMetricsBtn = document.getElementById('tabMetricsBtn');
const viewChat = document.getElementById('viewChat');
const viewViewer = document.getElementById('viewViewer');
const viewMetrics = document.getElementById('viewMetrics');

// Page Viewer Elements
const prevPageBtn = document.getElementById('prevPageBtn');
const nextPageBtn = document.getElementById('nextPageBtn');
const pageIndicator = document.getElementById('pageIndicator');
const pageOcrStatusBadge = document.getElementById('pageOcrStatusBadge');
const pageImgContainer = document.getElementById('pageImgContainer');
const pageTextContent = document.getElementById('pageTextContent');
const copyPageTextBtn = document.getElementById('copyPageTextBtn');

// Export Menu
const exportMarkdownBtn = document.getElementById('exportMarkdownBtn');
const exportJsonBtn = document.getElementById('exportJsonBtn');

// Lightbox Modal
const imageModal = document.getElementById('imageModal');
const modalImg = document.getElementById('modalImg');
const modalCaption = document.getElementById('modalCaption');
const closeModalBtn = document.getElementById('closeModalBtn');
const downloadModalImgBtn = document.getElementById('downloadModalImgBtn');

let activeFigures = [];
let documentPagesData = [];
let currentPageIndex = 0;
let conversationHistoryData = [];
let isVoiceRecording = false;
let recognition = null;

// Initialize Event Listeners
document.addEventListener('DOMContentLoaded', () => {
    setupUploadHandlers();
    setupChatHandlers();
    setupTabHandlers();
    setupPageViewerHandlers();
    setupVoiceHandlers();
    setupExportHandlers();
    setupModalHandlers();
    setupMobileMenu();
    setupPromptChips();
    loadExistingFigures();
    fetchDocumentPages();
});

// Mobile Drawer Sidebar Toggle
function setupMobileMenu() {
    if (mobileMenuBtn && sidebarPanel) {
        mobileMenuBtn.addEventListener('click', () => {
            sidebarPanel.classList.toggle('hidden');
        });
    }
}

// Tab Navigation Logic
function setupTabHandlers() {
    tabChatBtn.addEventListener('click', () => switchTab('chat'));
    tabViewerBtn.addEventListener('click', () => switchTab('viewer'));
    tabMetricsBtn.addEventListener('click', () => switchTab('metrics'));
}

function switchTab(tabName) {
    [tabChatBtn, tabViewerBtn, tabMetricsBtn].forEach(b => b.classList.remove('active-tab'));
    [viewChat, viewViewer, viewMetrics].forEach(v => v.classList.add('hidden'));

    if (tabName === 'chat') {
        tabChatBtn.classList.add('active-tab');
        viewChat.classList.remove('hidden');
    } else if (tabName === 'viewer') {
        tabViewerBtn.classList.add('active-tab');
        viewViewer.classList.remove('hidden');
        renderCurrentPage();
    } else if (tabName === 'metrics') {
        tabMetricsBtn.classList.add('active-tab');
        viewMetrics.classList.remove('hidden');
    }
}

// File Upload Logic
function setupUploadHandlers() {
    dropzone.addEventListener('click', () => pdfFileInput.click());

    dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('border-indigo-500', 'bg-indigo-500/10');
    });

    dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('border-indigo-500', 'bg-indigo-500/10');
    });

    dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('border-indigo-500', 'bg-indigo-500/10');
        if (e.dataTransfer.files.length > 0) {
            handleFileUpload(e.dataTransfer.files);
        }
    });

    pdfFileInput.addEventListener('change', () => {
        if (pdfFileInput.files.length > 0) {
            handleFileUpload(pdfFileInput.files);
        }
    });
}

async function handleFileUpload(files) {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
        alert('Please enter a valid Gemini API Key in the header.');
        return;
    }

    const ocrMode = ocrModeSelect ? ocrModeSelect.value : 'auto';
    const formData = new FormData();
    for (let file of files) {
        formData.append('files', file);
    }
    formData.append('api_key', apiKey);
    formData.append('ocr_mode', ocrMode);

    // UI Progress State with Shimmer
    uploadProgress.classList.remove('hidden');
    progressBar.style.width = '25%';
    uploadStatusText.innerText = 'Step 1/3: Extracting pages & scanning for OCR...';
    docStatusBadge.innerText = 'PROCESSING';
    docStatusBadge.className = 'text-[10px] font-mono px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 animate-pulse border border-amber-500/30';

    try {
        const response = await fetch(`${API_BASE}/api/upload`, {
            method: 'POST',
            body: formData
        });

        progressBar.style.width = '70%';
        uploadStatusText.innerText = 'Step 2/3: Indexing vector database...';

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || 'Failed to upload PDF');
        }

        const data = await response.json();
        progressBar.style.width = '100%';
        uploadStatusText.innerText = 'Step 3/3: Document ready!';

        // Update Metrics Stats
        if (statChunks) statChunks.innerText = data.chunks_indexed;
        if (statFigures) statFigures.innerText = data.figures.length;
        if (statScanned) statScanned.innerText = data.scanned_pages_count || 0;
        if (statOcr) statOcr.innerText = data.ocr_applied_count || 0;

        docStatusBadge.innerText = 'INDEXED';
        docStatusBadge.className = 'text-[10px] font-mono px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30';

        renderActiveDocList(files);
        renderFiguresGallery(data.figures);
        await fetchDocumentPages();

        setTimeout(() => {
            uploadProgress.classList.add('hidden');
        }, 1500);

    } catch (error) {
        alert(`Error uploading document: ${error.message}`);
        uploadProgress.classList.add('hidden');
        docStatusBadge.innerText = 'ERROR';
        docStatusBadge.className = 'text-[10px] font-mono px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30';
    }
}

function renderActiveDocList(files) {
    activeDocList.innerHTML = '';
    for (let file of files) {
        const item = document.createElement('div');
        item.className = 'flex items-center justify-between p-2.5 bg-slate-900/90 rounded-xl border border-slate-800 text-xs font-mono';
        item.innerHTML = `
            <div class="flex items-center gap-2 truncate">
                <i data-lucide="file-text" class="w-4 h-4 text-indigo-400 shrink-0"></i>
                <span class="truncate text-slate-200">${file.name}</span>
            </div>
            <span class="text-[10px] text-slate-500 shrink-0">${(file.size / 1024 / 1024).toFixed(1)}MB</span>
        `;
        activeDocList.appendChild(item);
    }
    lucide.createIcons();
}

// Fetch & Render Document Pages in PDF Page Viewer Tab
async function fetchDocumentPages() {
    try {
        const response = await fetch(`${API_BASE}/api/document-pages`);
        if (response.ok) {
            const data = await response.json();
            documentPagesData = data.pages || [];
            currentPageIndex = 0;
            if (documentPagesData.length > 0) {
                renderCurrentPage();
            }
        }
    } catch (e) {
        console.log('No document pages available yet.');
    }
}

function setupPageViewerHandlers() {
    prevPageBtn.addEventListener('click', () => {
        if (currentPageIndex > 0) {
            currentPageIndex--;
            renderCurrentPage();
        }
    });

    nextPageBtn.addEventListener('click', () => {
        if (currentPageIndex < documentPagesData.length - 1) {
            currentPageIndex++;
            renderCurrentPage();
        }
    });

    copyPageTextBtn.addEventListener('click', () => {
        if (documentPagesData[currentPageIndex]) {
            navigator.clipboard.writeText(documentPagesData[currentPageIndex].text);
            copyPageTextBtn.innerHTML = `<i data-lucide="check" class="w-3 h-3 text-emerald-400"></i> Copied!`;
            setTimeout(() => {
                copyPageTextBtn.innerHTML = `<i data-lucide="copy" class="w-3 h-3"></i> Copy Text`;
                lucide.createIcons();
            }, 1500);
            lucide.createIcons();
        }
    });
}

function renderCurrentPage() {
    if (documentPagesData.length === 0) {
        pageIndicator.innerText = `0 / 0`;
        pageImgContainer.innerHTML = `<p class="text-xs text-slate-500 font-mono text-center">Upload a PDF to view rendered page preview.</p>`;
        pageTextContent.innerText = `No text extracted yet. Process a PDF document.`;
        pageOcrStatusBadge.innerText = `OCR Status: Ready`;
        return;
    }

    const page = documentPagesData[currentPageIndex];
    pageIndicator.innerText = `Page ${page.page} of ${documentPagesData.length}`;

    if (page.page_image_url) {
        pageImgContainer.innerHTML = `
            <img src="${API_BASE}${page.page_image_url}" alt="Page ${page.page}" class="max-h-[55vh] w-auto rounded-xl shadow-xl border border-slate-800 object-contain">
        `;
    } else {
        pageImgContainer.innerHTML = `<div class="p-6 text-center text-slate-500 font-mono text-xs"><i data-lucide="file-text" class="w-8 h-8 mx-auto mb-2 opacity-50"></i>Standard text PDF page</div>`;
    }

    pageTextContent.innerText = page.text || '[No text extracted on this page]';

    if (page.ocr_applied) {
        pageOcrStatusBadge.innerText = `Scanned PDF - OCR: ${page.ocr_engine}`;
        pageOcrStatusBadge.className = `px-3 py-1 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-300 font-mono text-[11px]`;
    } else if (page.is_scanned) {
        pageOcrStatusBadge.innerText = `Scanned Image Page`;
        pageOcrStatusBadge.className = `px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-300 font-mono text-[11px]`;
    } else {
        pageOcrStatusBadge.innerText = `Digital Text Page`;
        pageOcrStatusBadge.className = `px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 font-mono text-[11px]`;
    }

    lucide.createIcons();
}

function jumpToDocumentPage(pageNum) {
    const idx = documentPagesData.findIndex(p => p.page == pageNum);
    if (idx !== -1) {
        currentPageIndex = idx;
        switchTab('viewer');
    }
}

// Load existing extracted figures
async function loadExistingFigures() {
    try {
        const response = await fetch(`${API_BASE}/api/figures`);
        if (response.ok) {
            const data = await response.json();
            if (data.figures && data.figures.length > 0) {
                renderFiguresGallery(data.figures);
                if (statFigures) statFigures.innerText = data.figures.length;
            }
        }
    } catch (e) {
        console.log('Backend not connected yet or no figures extracted.');
    }
}

function renderFiguresGallery(figures) {
    activeFigures = figures;
    if (figureCount) figureCount.innerText = figures.length;

    if (figures.length === 0) {
        figuresGallery.innerHTML = `
            <div class="col-span-2 text-center py-10 text-slate-500 text-xs font-mono">
                <i data-lucide="image-off" class="w-8 h-8 mx-auto mb-2 opacity-40"></i>
                No figures extracted.
            </div>
        `;
        lucide.createIcons();
        return;
    }

    figuresGallery.innerHTML = '';
    figures.forEach((fig) => {
        const card = document.createElement('div');
        card.className = 'relative group bg-slate-900/90 rounded-xl overflow-hidden border border-slate-800 hover:border-indigo-500/60 cursor-pointer transition-all duration-200 shadow-sm';
        card.innerHTML = `
            <img src="${API_BASE}${fig.url}" alt="${fig.filename}" class="w-full h-24 object-cover group-hover:scale-105 transition-transform duration-300">
            <div class="absolute bottom-0 inset-x-0 bg-slate-950/85 p-1.5 text-[9px] font-mono text-indigo-300 truncate">
                ${fig.filename}
            </div>
        `;
        card.addEventListener('click', () => openLightbox(`${API_BASE}${fig.url}`, fig.filename));
        figuresGallery.appendChild(card);
    });
}

// Chat & Streaming Logic
function setupChatHandlers() {
    chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const question = userInput.value.trim();
        if (question) {
            sendQuestion(question);
        }
    });

    clearChatBtn.addEventListener('click', async () => {
        conversationHistoryData = [];
        documentPagesData = [];
        currentPageIndex = 0;
        try {
            localStorage.removeItem('pdfchatbot_chat_history');
        } catch (e) {}
        
        try {
            await fetch(`${API_BASE}/api/clear-storage`, { method: 'POST' });
        } catch (e) {
            console.log('Error clearing server storage:', e);
        }


        renderCurrentPage();
        renderFiguresGallery([]);
        activeDocList.innerHTML = '';
        if (docStatusBadge) {
            docStatusBadge.innerText = 'READY';
            docStatusBadge.className = 'text-[10px] font-mono px-2.5 py-1 rounded-full bg-slate-800 text-slate-400 border border-slate-700';
        }
        if (statChunks) statChunks.innerText = '0';
        if (statFigures) statFigures.innerText = '0';
        if (statScanned) statScanned.innerText = '0';
        if (statOcr) statOcr.innerText = '0';

        chatStream.innerHTML = `
            <div class="flex items-start space-x-3.5 animate-fade-in-up">
                <div class="w-8 h-8 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center shrink-0 mt-0.5">
                    <i data-lucide="bot" class="w-4 h-4 text-indigo-400"></i>
                </div>
                <div class="chat-bubble ai-bubble p-4.5 rounded-2xl max-w-[88%] text-xs leading-relaxed font-sans">
                    <div class="flex items-center justify-between mb-1.5 border-b border-slate-800/60 pb-1.5">
                        <span class="font-bold text-indigo-300 font-sans tracking-tight">PDFChatbot Assistant</span>
                        <span class="text-[10px] font-mono text-slate-500">Cleared</span>
                    </div>
                    Session & temporary storage cleared. Upload a document to begin.
                </div>
            </div>
        `;

        lucide.createIcons();
    });
}


async function sendQuestion(question) {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
        alert('Please enter a valid Gemini API Key.');
        return;
    }

    appendUserMessage(question);
    userInput.value = '';

    const { messageContainer, textContentElement, figureContainer, actionsContainer } = createAiMessageBubble();

    try {
        const response = await fetch(`${API_BASE}/api/query-stream`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                question: question,
                api_key: apiKey
            })
        });

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || 'Streaming failed');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let fullResponse = '';
        let buffer = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop();

            for (let line of lines) {
                line = line.trim();
                if (line.startsWith('data: ')) {
                    const eventData = JSON.parse(line.replace('data: ', ''));

                    if (eventData.type === 'metadata' && eventData.figures) {
                        renderRetrievedFigures(eventData.figures, figureContainer);
                    } else if (eventData.type === 'token') {
                        fullResponse += eventData.content;
                        
                        let parsed = marked.parse(fullResponse);
                        parsed = parsed.replace(/\(Page (\d+)\)|\[Page (\d+)\]/gi, (match, p1, p2) => {
                            const pNum = p1 || p2;
                            return `<span class="citation-link" onclick="jumpToDocumentPage(${pNum})"><i data-lucide="file-text" class="w-3 h-3"></i> Page ${pNum}</span>`;
                        });

                        textContentElement.innerHTML = parsed;

                        textContentElement.querySelectorAll('img').forEach(img => {
                            const src = img.getAttribute('src');
                            if (src && !src.startsWith('http') && !src.startsWith('data:')) {
                                const cleanPath = src.startsWith('/') ? src : '/' + src;
                                img.src = `${API_BASE}${cleanPath}`;
                            }
                            img.onclick = () => openLightbox(img.src, img.alt || 'PDF Figure');
                        });

                        chatStream.scrollTop = chatStream.scrollHeight;
                    } else if (eventData.type === 'done') {
                        messageContainer.classList.remove('typing-cursor');
                        actionsContainer.classList.remove('hidden');
                        conversationHistoryData.push({ question, answer: fullResponse });
                    }
                }
            }
        }

        messageContainer.classList.remove('typing-cursor');
        actionsContainer.classList.remove('hidden');

    } catch (error) {
        textContentElement.innerHTML = `<span class="text-rose-400 font-mono">Error: ${error.message}</span>`;
        messageContainer.classList.remove('typing-cursor');
    }
}

function appendUserMessage(text) {
    const wrapper = document.createElement('div');
    wrapper.className = 'flex items-start justify-end space-x-3 animate-fade-in-up';
    wrapper.innerHTML = `
        <div class="user-bubble p-4 max-w-[82%] text-xs text-slate-100 font-sans shadow-md leading-relaxed">
            ${text}
        </div>
        <div class="w-8 h-8 rounded-xl bg-violet-500/20 border border-violet-500/30 flex items-center justify-center shrink-0">
            <i data-lucide="user" class="w-4 h-4 text-violet-300"></i>
        </div>
    `;
    chatStream.appendChild(wrapper);
    chatStream.scrollTop = chatStream.scrollHeight;
    lucide.createIcons();
}

function createAiMessageBubble() {
    const wrapper = document.createElement('div');
    wrapper.className = 'flex items-start space-x-3.5 animate-fade-in-up';

    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble ai-bubble p-4.5 rounded-2xl max-w-[88%] text-xs leading-relaxed typing-cursor w-full font-sans';

    const header = document.createElement('div');
    header.className = 'font-sans font-bold text-indigo-300 text-xs mb-2 pb-1 border-b border-slate-800/60 flex items-center justify-between';
    header.innerHTML = `
        <span class="flex items-center gap-1.5"><i data-lucide="sparkles" class="w-3.5 h-3.5 text-indigo-400"></i> PDFChatbot Assistant</span>
    `;

    const textContentElement = document.createElement('div');
    textContentElement.className = 'prose prose-invert prose-xs max-w-none font-sans leading-relaxed';

    const figureContainer = document.createElement('div');
    figureContainer.className = 'mt-3 pt-3 border-t border-slate-800/80 hidden';

    const actionsContainer = document.createElement('div');
    actionsContainer.className = 'mt-3 pt-2 border-t border-slate-800/60 flex items-center gap-3 text-[11px] font-mono text-slate-400 hidden';
    actionsContainer.innerHTML = `
        <button class="hover:text-indigo-300 flex items-center gap-1 transition-colors copy-ans-btn"><i data-lucide="copy" class="w-3 h-3"></i> Copy</button>
        <button class="hover:text-violet-300 flex items-center gap-1 transition-colors speak-ans-btn"><i data-lucide="volume-2" class="w-3 h-3"></i> Read Aloud</button>
    `;

    actionsContainer.querySelector('.copy-ans-btn').onclick = function() {
        navigator.clipboard.writeText(textContentElement.innerText);
        this.innerHTML = `<i data-lucide="check" class="w-3 h-3 text-emerald-400"></i> Copied`;
        setTimeout(() => {
            this.innerHTML = `<i data-lucide="copy" class="w-3 h-3"></i> Copy`;
            lucide.createIcons();
        }, 1500);
        lucide.createIcons();
    };

    actionsContainer.querySelector('.speak-ans-btn').onclick = function() {
        speakText(textContentElement.innerText);
    };

    bubble.appendChild(header);
    bubble.appendChild(textContentElement);
    bubble.appendChild(figureContainer);
    bubble.appendChild(actionsContainer);

    wrapper.innerHTML = `
        <div class="w-8 h-8 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center shrink-0 mt-0.5">
            <i data-lucide="bot" class="w-4 h-4 text-indigo-400"></i>
        </div>
    `;
    wrapper.appendChild(bubble);

    chatStream.appendChild(wrapper);
    chatStream.scrollTop = chatStream.scrollHeight;
    lucide.createIcons();

    return { messageContainer: bubble, textContentElement, figureContainer, actionsContainer };
}

function renderRetrievedFigures(figures, container) {
    if (!figures || figures.length === 0) return;

    container.classList.remove('hidden');
    container.innerHTML = `
        <p class="text-[10px] font-mono text-violet-300 mb-2 font-semibold uppercase flex items-center gap-1.5">
            <i data-lucide="sparkles" class="w-3 h-3 text-violet-400"></i> Retrieved PDF Figures:
        </p>
        <div class="flex gap-2.5 overflow-x-auto pb-1">
            ${figures.map(fig => `
                <div class="shrink-0 w-32 bg-slate-950 rounded-xl border border-slate-800 hover:border-indigo-500 cursor-pointer overflow-hidden group transition-all"
                     onclick="openLightbox('${API_BASE}${fig.url}', '${fig.filename}')">
                    <img src="${API_BASE}${fig.url}" alt="${fig.filename}" class="w-full h-20 object-cover group-hover:scale-105 transition-transform duration-300">
                    <p class="text-[9px] font-mono text-slate-400 p-1 truncate text-center bg-slate-900">${fig.filename}</p>
                </div>
            `).join('')}
        </div>
    `;
    lucide.createIcons();
}

// Speech Synthesis & Voice Search
function setupVoiceHandlers() {
    if ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window) {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognition = new SpeechRec();
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = () => {
            isVoiceRecording = true;
            voiceMicBtn.classList.add('recording-active');
        };

        recognition.onresult = (e) => {
            const transcript = e.results[0][0].transcript;
            userInput.value = transcript;
            isVoiceRecording = false;
            voiceMicBtn.classList.remove('recording-active');
        };

        recognition.onerror = () => {
            isVoiceRecording = false;
            voiceMicBtn.classList.remove('recording-active');
        };

        recognition.onend = () => {
            isVoiceRecording = false;
            voiceMicBtn.classList.remove('recording-active');
        };

        voiceMicBtn.addEventListener('click', () => {
            if (isVoiceRecording) {
                recognition.stop();
            } else {
                recognition.start();
            }
        });
    } else {
        if (voiceMicBtn) voiceMicBtn.style.display = 'none';
    }
}

function speakText(text) {
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const cleanText = text.replace(/[*#_\[\]()]/g, '');
        const utterance = new SpeechSynthesisUtterance(cleanText);
        window.speechSynthesis.speak(utterance);
    }
}

// Lightbox Modal & Inspector
function setupModalHandlers() {
    closeModalBtn.addEventListener('click', () => {
        imageModal.classList.add('hidden');
    });

    imageModal.addEventListener('click', (e) => {
        if (e.target === imageModal) {
            imageModal.classList.add('hidden');
        }
    });

    downloadModalImgBtn.addEventListener('click', () => {
        if (modalImg.src) {
            const a = document.createElement('a');
            a.href = modalImg.src;
            a.download = modalCaption.innerText || 'pdf_figure.png';
            a.click();
        }
    });
}

function openLightbox(url, caption) {
    modalImg.src = url;
    modalCaption.innerText = caption;
    imageModal.classList.remove('hidden');

    if (inspectorContainer) {
        inspectorContainer.innerHTML = `
            <div class="w-full h-full flex flex-col items-center">
                <img src="${url}" alt="${caption}" class="max-h-48 w-auto rounded-xl border border-indigo-500/40 shadow-xl mb-2 object-contain">
                <p class="text-[11px] font-mono text-indigo-300 font-bold truncate w-full text-center">${caption}</p>
                <span class="text-[10px] font-mono text-slate-400 mt-1">HD Inspector Preview</span>
            </div>
        `;
    }
}

// Export Chat History
function setupExportHandlers() {
    exportMarkdownBtn.addEventListener('click', () => {
        if (conversationHistoryData.length === 0) {
            alert('No conversation history to export.');
            return;
        }
        let md = `# PDFChatbot RAG Conversation Log\n\n`;
        conversationHistoryData.forEach((item, i) => {
            md += `### Q${i + 1}: ${item.question}\n\n${item.answer}\n\n---\n\n`;
        });
        downloadBlob(md, 'pdfchatbot_chat_history.md', 'text/markdown');
    });

    exportJsonBtn.addEventListener('click', () => {
        if (conversationHistoryData.length === 0) {
            alert('No conversation history to export.');
            return;
        }
        downloadBlob(JSON.stringify(conversationHistoryData, null, 2), 'pdfchatbot_chat_history.json', 'application/json');
    });
}

function downloadBlob(content, filename, contentType) {
    const blob = new Blob([content], { type: contentType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

// Prompt Chips & Intelligence Action Buttons
function setupPromptChips() {
    const autoSummarizeBtn = document.getElementById('autoSummarizeBtn');
    const autoFaqBtn = document.getElementById('autoFaqBtn');

    if (autoSummarizeBtn) {
        autoSummarizeBtn.addEventListener('click', async () => {
            const apiKey = apiKeyInput.value.trim();
            if (!apiKey) {
                alert('Please enter a valid Gemini API Key.');
                return;
            }
            appendUserMessage('✨ Generate Executive Summary of Document');
            const { messageContainer, textContentElement, actionsContainer } = createAiMessageBubble();

            try {
                const response = await fetch(`${API_BASE}/api/summarize`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ api_key: apiKey })
                });
                if (!response.ok) {
                    const err = await response.json();
                    throw new Error(err.detail || 'Summarization failed');
                }
                const data = await response.json();
                textContentElement.innerHTML = marked.parse(data.summary);
                messageContainer.classList.remove('typing-cursor');
                actionsContainer.classList.remove('hidden');
                conversationHistoryData.push({ question: '✨ Generate Executive Summary of Document', answer: data.summary });
                saveChatHistory();
            } catch (e) {
                textContentElement.innerHTML = `<span class="text-rose-400 font-mono">Error: ${e.message}</span>`;
                messageContainer.classList.remove('typing-cursor');
            }
        });
    }

    if (autoFaqBtn) {
        autoFaqBtn.addEventListener('click', async () => {
            const apiKey = apiKeyInput.value.trim();
            if (!apiKey) {
                alert('Please enter a valid Gemini API Key.');
                return;
            }
            appendUserMessage('❓ Generate Document FAQs');
            const { messageContainer, textContentElement, actionsContainer } = createAiMessageBubble();

            try {
                const response = await fetch(`${API_BASE}/api/generate-faqs`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ api_key: apiKey })
                });
                if (!response.ok) {
                    const err = await response.json();
                    throw new Error(err.detail || 'FAQ generation failed');
                }
                const data = await response.json();
                textContentElement.innerHTML = marked.parse(data.faqs);
                messageContainer.classList.remove('typing-cursor');
                actionsContainer.classList.remove('hidden');
                conversationHistoryData.push({ question: '❓ Generate Document FAQs', answer: data.faqs });
                saveChatHistory();
            } catch (e) {
                textContentElement.innerHTML = `<span class="text-rose-400 font-mono">Error: ${e.message}</span>`;
                messageContainer.classList.remove('typing-cursor');
            }
        });
    }

    document.querySelectorAll('.prompt-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            userInput.value = chip.innerText;
            chatForm.dispatchEvent(new Event('submit'));
        });
    });

    restoreChatHistory();
}

function saveChatHistory() {
    try {
        localStorage.setItem('pdfchatbot_chat_history', JSON.stringify(conversationHistoryData));
    } catch (e) {
        console.log('LocalStorage save error:', e);
    }
}

function restoreChatHistory() {
    try {
        const saved = localStorage.getItem('pdfchatbot_chat_history');
        if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed) && parsed.length > 0) {
                conversationHistoryData = parsed;
            }
        }
    } catch (e) {
        console.log('LocalStorage restore error:', e);
    }
}
