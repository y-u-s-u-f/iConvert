// DOM Elements
const uploadView = document.getElementById('upload-view');
const singleFileView = document.getElementById('single-file-view');
const batchView = document.getElementById('batch-view');
const fileInput = document.getElementById('file-input');
const initialDropArea = document.getElementById('initial-drop-area');

// Single File View Elements
const previewImage = document.getElementById('preview-image');
const imageInfo = document.getElementById('image-info');
const singleResultsList = document.getElementById('single-results-list');

// Batch View Elements
const fileList = document.getElementById('file-list');
const formatSelect = document.getElementById('format-select');
const downloadZipButton = document.getElementById('download-zip-button');
const batchSizeInfo = document.getElementById('batch-size-info');

// Floating controls
const addMoreButton = document.getElementById('add-more-button');

// State
let batchFiles = [];
let singleFileObject = null;
let objectUrls = [];

// --- Event Listeners ---
fileInput.addEventListener('change', (e) => handleFiles(e.target.files));
document.addEventListener('paste', handlePasteEvent);
document.body.addEventListener('drop', handleDrop, false);
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(e => document.body.addEventListener(e, preventDefaults, false));

// Drag-and-drop UI listeners
initialDropArea.addEventListener('dragenter', () => initialDropArea.classList.add('drag-over-initial'));
initialDropArea.addEventListener('dragleave', () => initialDropArea.classList.remove('drag-over-initial'));
document.body.addEventListener('dragenter', handleDragEnterBody);
document.body.addEventListener('dragleave', handleDragLeaveBody);

// Button listeners
addMoreButton.addEventListener('click', () => {
    if (!addMoreButton.classList.contains('is-dragging')) {
        fileInput.click();
    }
});
downloadZipButton.addEventListener('click', createAndDownloadZip);
formatSelect.addEventListener('change', updateBatchSizeInfo);

// --- Core Logic ---
function preventDefaults(e) { e.preventDefault(); e.stopPropagation(); }

function handleDrop(e) { 
    addMoreButton.classList.remove('is-dragging');
    handleFiles(e.dataTransfer.files); 
}

function handleDragEnterBody(e) {
    if (uploadView.classList.contains('hidden')) {
        addMoreButton.classList.add('is-dragging');
    }
}

function handleDragLeaveBody(e) {
    if (e.relatedTarget === null || e.relatedTarget.nodeName === "HTML") {
         addMoreButton.classList.remove('is-dragging');
    }
}

function handlePasteEvent(event) {
    const items = Array.from((event.clipboardData || event.originalEvent?.clipboardData)?.items || []);
    const imageItem = items.find(item => item.kind === 'file' && item.type.startsWith('image/'));
    if (imageItem) {
        const blob = imageItem.getAsFile();
        const file = new File([blob], `pasted-image-${Date.now()}.${blob.type.split('/')[1]}`, { type: blob.type });
        handleFiles([file]);
        return;
    }
    const textItem = items.find(item => item.kind === 'string' && item.type === 'text/plain');
    if (textItem) {
        textItem.getAsString(text => {
            const urlRegex = /^(https?:\/\/[^\s$.?#].[^\s]*)$/i;
            if (urlRegex.test(text)) {
                handleUrlPaste(text);
            } else {
                showErrorToast('Pasted text is not a valid URL.');
            }
        });
    }
}

async function handleUrlPaste(url) {
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
        const contentType = response.headers.get('Content-Type');
        if (!contentType || !contentType.startsWith('image/')) {
            throw new Error('Link does not point to a valid image.');
        }
        const blob = await response.blob();
        let filename = url.substring(url.lastIndexOf('/') + 1).split('?')[0] || `pasted-image-${Date.now()}`;
        const file = new File([blob], filename, { type: blob.type });
        file.sourceUrl = url; // Attach source URL to the file object
        handleFiles([file]);
    } catch (error) {
        console.error('Error fetching pasted URL:', error);
        showErrorToast(error.message || 'Could not fetch image from link.');
    }
}

function handleFiles(files) {
    const imageFiles = Array.from(files).filter(file => file.type.startsWith('image/'));
    if (imageFiles.length === 0) return;
    const isAddingToBatch = !batchView.classList.contains('hidden');
    if (!isAddingToBatch) {
        resetApp();
    }
    uploadView.classList.add('hidden');
    addMoreButton.classList.remove('hidden');
    if (!isAddingToBatch && imageFiles.length === 1) {
        setupSingleFileView(imageFiles[0]);
    } else {
        setupBatchView(imageFiles);
    }
}

function resetApp() {
    batchFiles = [];
    singleFileObject = null;
    objectUrls.forEach(url => URL.revokeObjectURL(url));
    objectUrls = [];
    fileInput.value = '';
    uploadView.classList.remove('hidden');
    singleFileView.classList.add('hidden');
    batchView.classList.add('hidden');
    addMoreButton.classList.add('hidden');
    singleResultsList.innerHTML = '';
    fileList.innerHTML = '';
}

// --- Single File Mode Functions ---
function setupSingleFileView(file) {
    singleFileView.classList.remove('hidden');
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            singleFileObject = { file, img };
            previewImage.src = img.src;
            
            let infoHTML = `<span>${img.width}x${img.height}</span><span class="mx-1">•</span><span>${formatFileSize(file.size)}</span><span class="mx-1">•</span><span>${file.name.split('.').pop().toUpperCase()}</span>`;
            if (file.sourceUrl) {
                infoHTML += `<a href="${file.sourceUrl}" target="_blank" rel="noopener noreferrer" class="ml-2 inline-flex items-center gap-1 text-blue-500 hover:underline text-sm" title="View Original URL">
                    <svg class="w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2 2 0 0018 18.75V10.5m-4.5 4.5L18 6m0 0v3.75m0-3.75H13.5" /></svg>
                    View Original
                </a>`;
            }
            imageInfo.innerHTML = infoHTML;

            generateSingleDownloads(img, file);
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

function generateSingleDownloads(img, originalFile) {
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const baseFilename = originalFile.name.split('.').slice(0, -1).join('.') || 'image';
    const allFormats = [{ f: 'png', m: 'image/png' }, { f: 'jpeg', m: 'image/jpeg' }, { f: 'webp', m: 'image/webp' }, { f: 'gif', m: 'image/gif' }, { f: 'bmp', m: 'image/bmp' }];
    singleResultsList.innerHTML = '';
    const originalFormatInfo = allFormats.find(fmt => fmt.m === originalFile.type);
    const formatsToConvert = allFormats.filter(fmt => fmt.m !== originalFile.type);
    formatsToConvert.forEach(({ f, m }) => {
        try {
            const dataUrl = canvas.toDataURL(m, 1.0);
            singleResultsList.appendChild(createDownloadRow(f.toUpperCase(), `${baseFilename}.${f}`, dataUrl, getFileSizeFromDataUrl(dataUrl), false));
        } catch (err) { console.warn(`Could not convert to ${f}:`, err); }
    });
    if (originalFormatInfo) {
        const objectUrl = URL.createObjectURL(originalFile);
        objectUrls.push(objectUrl);
        singleResultsList.appendChild(createDownloadRow(originalFormatInfo.f.toUpperCase(), originalFile.name, objectUrl, formatFileSize(originalFile.size), true));
    }
}

function createDownloadRow(formatName, filename, dataUrl, fileSize, isOriginal = false) {
    const row = document.createElement('div');
    row.className = 'download-row p-4 flex justify-between items-center';
    let leftSideHTML = `<div class="flex items-center gap-3"><span class="text-lg font-semibold">${formatName}</span><span class="text-sm text-gray-500 dark:text-gray-400 font-medium">${fileSize}</span>`;
    if (isOriginal) {
        leftSideHTML += `<span class="text-xs font-bold text-blue-600 bg-blue-100 dark:bg-blue-900/50 dark:text-blue-400 px-2 py-1 rounded-full">Original</span>`;
    }
    leftSideHTML += `</div>`;
    row.innerHTML = `${leftSideHTML}<a href="${dataUrl}" download="${filename}" class="bg-green-500 text-white font-bold py-2 px-5 rounded-lg hover:bg-green-600 transition-all duration-300 shadow-sm text-sm">Download</a>`;
    return row;
}

// --- Batch Mode Functions ---
function setupBatchView(files) {
    singleFileView.classList.add('hidden');
    batchView.classList.remove('hidden');
    files.forEach(file => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const newFile = { file, dataUrl: e.target.result, id: `file-${Date.now()}-${Math.random()}` };
            if (!batchFiles.some(f => f.file.name === newFile.file.name && f.file.size === newFile.file.size)) {
                 batchFiles.push(newFile);
            }
            renderBatchList();
            updateBatchSizeInfo();
        };
        reader.readAsDataURL(file);
    });
}

function renderBatchList() {
    fileList.innerHTML = '';
    batchFiles.forEach(fileData => {
        const fileItem = document.createElement('div');
        fileItem.className = 'p-3 bg-white dark:bg-gray-800 rounded-xl shadow-sm flex items-center justify-between gap-3';
        
        let sourceLinkButton = '';
        if (fileData.file.sourceUrl) {
            sourceLinkButton = `<a href="${fileData.file.sourceUrl}" target="_blank" rel="noopener noreferrer" class="p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg" title="View Original URL">
                <svg class="w-5 h-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-4.5 4.5L18 6m0 0v3.75m0-3.75H13.5" /></svg>
            </a>`;
        }

        fileItem.innerHTML = `
            <div class="flex items-center gap-4 overflow-hidden">
                <img src="${fileData.dataUrl}" class="w-16 h-16 object-cover rounded-lg flex-shrink-0" alt="">
                <div>
                    <p class="font-semibold truncate">${fileData.file.name}</p>
                    <p class="text-sm text-gray-500 dark:text-gray-400">${formatFileSize(fileData.file.size)}</p>
                </div>
            </div>
            <div class="flex items-center gap-2">
                ${sourceLinkButton}
                <button onclick="removeBatchFile('${fileData.id}')" class="p-2 text-red-500 hover:bg-red-100 dark:hover:bg-red-800 rounded-lg" title="Remove"><svg class="w-5 h-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" /></svg></button>
            </div>`;
        fileList.appendChild(fileItem);
    });
}

async function updateBatchSizeInfo() {
    if(batchFiles.length === 0) {
        batchSizeInfo.innerHTML = '';
        return;
    }
    
    const originalTotalSize = batchFiles.reduce((acc, curr) => acc + curr.file.size, 0);
    
    let estimatedTotalSize = 0;
    const mimeType = `image/${formatSelect.value}`;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    for (const fileData of batchFiles) {
        const img = await (new Promise(resolve => {
            const i = new Image();
            i.onload = () => resolve(i);
            i.src = fileData.dataUrl;
        }));
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL(mimeType);
        estimatedTotalSize += getByteSizeFromDataUrl(dataUrl);
    }
    
    batchSizeInfo.innerHTML = `
        Original: <span class="font-bold">${formatFileSize(originalTotalSize)}</span>
        <span class="mx-2">→</span>
        Estimated ${formatSelect.value.toUpperCase()}: <span class="font-bold">${formatFileSize(estimatedTotalSize)}</span>
    `;
}

async function createAndDownloadZip() {
    if (batchFiles.length === 0) return;
    const targetFormat = formatSelect.value;
    const mimeType = `image/${targetFormat}`;
    const zip = new JSZip();
    downloadZipButton.disabled = true;
    downloadZipButton.textContent = 'Zipping...';
    for (const fileData of batchFiles) {
        const blob = await convertToBlob(fileData.dataUrl, mimeType);
        const baseFilename = fileData.file.name.split('.').slice(0, -1).join('.') || 'image';
        zip.file(`${baseFilename}.${targetFormat}`, blob);
    }
    const content = await zip.generateAsync({ type: "blob" });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = `converted-images-${Date.now()}.zip`;
    link.click();
    URL.revokeObjectURL(link.href);
    downloadZipButton.disabled = false;
    downloadZipButton.innerHTML = `<svg class="w-5 h-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg> Download All (.zip)`;
}

function removeBatchFile(fileId) {
    batchFiles = batchFiles.filter(f => f.id !== fileId);
    renderBatchList();
    updateBatchSizeInfo();
    if (batchFiles.length === 0) resetApp();
}

// --- Utility Functions ---
function showErrorToast(message) {
    const existingToast = document.getElementById('error-toast');
    if (existingToast) existingToast.remove();
    const toast = document.createElement('div');
    toast.id = 'error-toast';
    toast.className = 'fixed bottom-8 left-8 bg-red-600 text-white text-sm font-semibold py-3 px-5 rounded-lg shadow-lg transform translate-y-20 opacity-0 transition-all duration-300 ease-out z-50';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.classList.remove('translate-y-20', 'opacity-0');
    }, 10);
    setTimeout(() => {
        toast.classList.add('translate-y-20', 'opacity-0');
        setTimeout(() => { if (toast.parentElement) toast.remove(); }, 300);
    }, 4000);
}

function convertToBlob(dataUrl, mimeType) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            canvas.getContext('2d').drawImage(img, 0, 0);
            canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Canvas to Blob failed')), mimeType, 1.0);
        };
        img.onerror = reject;
        img.src = dataUrl;
    });
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024, i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${['Bytes', 'KB', 'MB', 'GB'][i]}`;
}

function getByteSizeFromDataUrl(dataUrl) {
    const base64 = dataUrl.split(',')[1];
    if (!base64) return 0;
    return Math.ceil(base64.length / 4) * 3;
}

function getFileSizeFromDataUrl(dataUrl) {
    return formatFileSize(getByteSizeFromDataUrl(dataUrl));
}