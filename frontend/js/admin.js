// qr-digital-menu-system/frontend/js/admin.js
const MAX_PRODUCTS_UPDATE_PERCENT = 0.3;

// Optimize Cloudinary images – strips any existing transforms, injects the right width
function getOptimizedImageUrl(url, width) {
    if (!url || typeof url !== 'string') return url || '';
    if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
        const w = width || 600;
        return url.replace(
            /\/upload\/(?:(?:[a-z]_[a-zA-Z0-9:.,]+,?)+\/)?/,
            `/upload/f_auto,q_auto,w_${w}/`
        );
    }
    return url;
}

function getLogoImageUrl(url)      { return getOptimizedImageUrl(url, 400); }

function getThumbnailImageUrl(url) { return getOptimizedImageUrl(url, 200); }

function initializeMobileMenu() {
    const mobileMenuButton = document.getElementById('mobileMenuButton');
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const closeBtn = document.getElementById('sidebarCloseBtn');
    
    if (mobileMenuButton && sidebar) {
        const newButton = mobileMenuButton.cloneNode(true);
        mobileMenuButton.parentNode.replaceChild(newButton, mobileMenuButton);
        
        const freshButton = document.getElementById('mobileMenuButton');

        function openSidebar() {
            sidebar.classList.add('mobile-open');
            if (backdrop) backdrop.classList.add('active');
            document.body.style.overflow = 'hidden';
        }

        function closeSidebar() {
            sidebar.classList.remove('mobile-open');
            if (backdrop) backdrop.classList.remove('active');
            document.body.style.overflow = '';
        }
        
        freshButton.addEventListener('click', function(e) {
            e.stopPropagation();
            if (sidebar.classList.contains('mobile-open')) {
                closeSidebar();
            } else {
                openSidebar();
            }
        });

        if (closeBtn) {
            closeBtn.addEventListener('click', closeSidebar);
        }

        if (backdrop) {
            backdrop.addEventListener('click', closeSidebar);
        }
        
        const sidebarLinks = sidebar.querySelectorAll('nav a, #logoutBtn');
        sidebarLinks.forEach(link => {
            link.addEventListener('click', function() {
                if (window.innerWidth < 1024) {
                    closeSidebar();
                }
            });
        });
        
        document.addEventListener('click', function(e) {
            if (window.innerWidth < 1024 && 
                sidebar.classList.contains('mobile-open') &&
                !sidebar.contains(e.target) &&
                e.target !== freshButton && 
                !freshButton.contains(e.target)) {
                closeSidebar();
            }
        });
        
        window.addEventListener('resize', function() {
            if (window.innerWidth >= 1024 && sidebar.classList.contains('mobile-open')) {
                closeSidebar();
            }
        });
        
        return true;
    } else {
        return false;
    }
}

let currentStore = null;
let allProducts = [];
let currentPage = 1;
let productsPerPage = 8;
let currentStoreData = null;
let currentStoreWallpaper = '';
let wallpaperSelection = {};

let allStoreCategories = [];
let currentCategoryPage = 1;
let categoriesPerPage = 10;
let categorySearchTerm = '';

function updateCategoryPaginationControls(total, page, pages) {
    const paginationContainer = document.getElementById('categoryPaginationContainer');
    if (!paginationContainer) return;
    
    if (!total || total === 0 || pages <= 1) {
        paginationContainer.innerHTML = '';
        return;
    }
    
    const start = ((page - 1) * categoriesPerPage) + 1;
    const end = Math.min(page * categoriesPerPage, total);
    const pageNumbersHTML = generateCategoryPageNumbers(page, pages);
    
    paginationContainer.innerHTML = `
        <div class="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4">
            <div class="text-xs sm:text-sm text-gray-600">
                Showing ${start} to ${end} of ${total} categories
            </div>
            <div class="flex items-center space-x-1 sm:space-x-2" id="categoryPaginationButtons">
                <button data-cat-page="${page - 1}" class="cat-pagination-btn prev-btn px-2.5 py-1 text-xs rounded border ${page <= 1 ? 'bg-gray-100 text-gray-400 cursor-not-allowed border-gray-200' : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-300'}" ${page <= 1 ? 'disabled' : ''}>
                    Previous
                </button>
                ${pageNumbersHTML}
                <button data-cat-page="${page + 1}" class="cat-pagination-btn next-btn px-2.5 py-1 text-xs rounded border ${page >= pages ? 'bg-gray-100 text-gray-400 cursor-not-allowed border-gray-200' : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-300'}" ${page >= pages ? 'disabled' : ''}>
                    Next
                </button>
            </div>
        </div>
    `;
}

function generateCategoryPageNumbers(currentPage, totalPages) {
    let pages = [];
    pages.push(1);
    
    let start = Math.max(2, currentPage - 1);
    let end = Math.min(totalPages - 1, currentPage + 1);
    
    if (start > 2) pages.push('...');
    
    for (let i = start; i <= end; i++) {
        pages.push(i);
    }
    
    if (end < totalPages - 1) pages.push('...');
    if (totalPages > 1) pages.push(totalPages);
    
    return pages.map(page => {
        if (page === '...') {
            return '<span class="px-2 py-1 text-xs text-gray-400">...</span>';
        }
        return `
            <button data-cat-page="${page}" class="cat-page-btn px-2.5 py-1 text-xs rounded border ${page === currentPage ? 'bg-blue-600 text-white border-blue-600 font-semibold' : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-300'}">
                ${page}
            </button>
        `;
    }).join('');
}

function changeCategoryPage(newPage) {
    if (newPage === currentCategoryPage) return;
    currentCategoryPage = newPage;
    renderCategoriesTable();
}

function updatePaginationControls(pagination) {
    const paginationContainer = document.getElementById('paginationContainer');
    
    if (!paginationContainer) {
        createPaginationContainer();
        return;
    }

    const { page, pages, total } = pagination || {};
    
    if (!page || !pages || pages <= 1) {
        paginationContainer.innerHTML = '';
        return;
    }
    
    const pageNumbersHTML = generatePageNumbers(page, pages);
    
    paginationContainer.innerHTML = `
        <div class="flex items-center justify-between mt-6">
            <div class="text-sm text-gray-700">
                Showing ${((page - 1) * productsPerPage) + 1} to ${Math.min(page * productsPerPage, total)} of ${total} products
            </div>
            <div class="flex space-x-2" id="paginationButtons">
                <button data-page="${page - 1}" class="pagination-btn prev-btn px-3 py-1 rounded border ${page <= 1 ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-white text-gray-700 hover:bg-gray-50'}" ${page <= 1 ? 'disabled' : ''}>
                    Previous
                </button>
                
                ${pageNumbersHTML}
                
                <button data-page="${page + 1}" class="pagination-btn next-btn px-3 py-1 rounded border ${page >= pages ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-white text-gray-700 hover:bg-gray-50'}" ${page >= pages ? 'disabled' : ''}>
                    Next
                </button>
            </div>
        </div>
    `;
    
    setupPaginationEventListeners();
}

function setupPaginationEventListeners() {
    const paginationContainer = document.getElementById('paginationContainer');
    if (!paginationContainer) return;
    
    paginationContainer.addEventListener('click', function(e) {
        if (e.target.classList.contains('pagination-btn') && !e.target.disabled) {
            const newPage = parseInt(e.target.dataset.page);
            if (!isNaN(newPage) && newPage !== currentPage) {
                changePage(newPage);
            }
        }
        
        if (e.target.classList.contains('page-btn') && !e.target.disabled) {
            const newPage = parseInt(e.target.dataset.page);
            if (!isNaN(newPage) && newPage !== currentPage) {
                changePage(newPage);
            }
        }
    });
}

function generatePageNumbers(currentPage, totalPages) {
    let pages = [];
    
    pages.push(1);
    
    let start = Math.max(2, currentPage - 1);
    let end = Math.min(totalPages - 1, currentPage + 1);
    
    if (start > 2) pages.push('...');
    
    for (let i = start; i <= end; i++) {
        pages.push(i);
    }
    
    if (end < totalPages - 1) pages.push('...');
    
    if (totalPages > 1) pages.push(totalPages);
    
    return pages.map(page => {
        if (page === '...') {
            return '<span class="px-2 py-1">...</span>';
        }
        return `
            <button data-page="${page}" class="page-btn px-3 py-1 rounded border ${page === currentPage ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}">
                ${page}
            </button>
        `;
    }).join('');
}

function changePage(newPage) {
    if (newPage === currentPage) return;
    
    currentPage = newPage;
    const productFilterCategorySelect = document.getElementById('productFilterCategory');
    const productSearchInput = document.getElementById('productSearchInput');
    
    fetchProductsForDisplay(productFilterCategorySelect.value, productSearchInput.value.trim())
        .then(() => {
            const productsSection = document.getElementById('your-products-section');
            if (productsSection) {
                productsSection.scrollIntoView({ 
                    behavior: 'smooth', 
                    block: 'start'
                });
            }
        });
}

function createPaginationContainer() {
    const productsSection = document.getElementById('your-products-section');
    if (!productsSection) return;
    
    let paginationContainer = document.getElementById('paginationContainer');
    
    if (!paginationContainer) {
        paginationContainer = document.createElement('div');
        paginationContainer.id = 'paginationContainer';
        paginationContainer.className = 'mt-6';
        
        const table = productsSection.querySelector('table');
        if (table) {
            table.parentNode.insertBefore(paginationContainer, table.nextSibling);
        } else {
            productsSection.appendChild(paginationContainer);
        }
    }
    
    return paginationContainer;
}

function clearPaginationControls() {
    const paginationContainer = document.getElementById('paginationContainer');
    if (paginationContainer) {
        paginationContainer.innerHTML = '';
    }
}

function resetToFirstPage() {
    currentPage = 1;
    clearPaginationControls();
}

function initializeTelegramLinks() {
    const container = document.getElementById('telegramLinksContainer');
    const addBtn = document.getElementById('addTelegramLinkBtn');
    
    if (!container || !addBtn) {
        return;
    }
    
    container.innerHTML = '';
    
    addBtn.addEventListener('click', addTelegramLinkField);
    
    if (currentStore && currentStore.telegramLinks && currentStore.telegramLinks.length > 0) {
        currentStore.telegramLinks.forEach(link => {
            addTelegramLinkField(link.name, link.url);
        });
    } else {
        addTelegramLinkField();
    }
}

function addTelegramLinkField(name = '', url = '') {
    const container = document.getElementById('telegramLinksContainer');
    if (!container) return;
    
    const existingLinks = container.querySelectorAll('.telegram-link-item');
    if (existingLinks.length >= 5) {
        showMessageModal('Limit Reached', 'You can only add up to 5 Telegram links.', true);
        return;
    }
    
    const linkId = Date.now();
    const linkItem = document.createElement('div');
    linkItem.className = 'telegram-link-item';
    linkItem.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
            <div>
                <label class="block text-gray-700 text-sm font-semibold mb-2">Agent Name:</label>
                <input type="text" class="telegram-link-name telegram-link-input" 
                    placeholder="e.g., Sales Agent 1" value="${name}" maxlength="50" required>
                <p class="text-xs text-gray-500 mt-1">Name to display for this agent</p>
            </div>
            <div>
                <label class="block text-gray-700 text-sm font-semibold mb-2">Telegram URL:</label>
                <input type="url" class="telegram-link-url telegram-link-input" 
                    placeholder="https://t.me/username" value="${url}" required>
                <p class="text-xs text-gray-500 mt-1">Full Telegram profile URL (https://t.me/username)</p>
            </div>
        </div>
        <button type="button" class="remove-telegram-link">
            <i class="fas fa-trash mr-1"></i>Remove Link
        </button>
    `;
    
    container.appendChild(linkItem);
    
    const removeBtn = linkItem.querySelector('.remove-telegram-link');
    removeBtn.addEventListener('click', function() {
        linkItem.remove();
        updateAddButtonVisibility();
    });

    updateAddButtonVisibility();
}

function updateAddButtonVisibility() {
    const container = document.getElementById('telegramLinksContainer');
    const addBtn = document.getElementById('addTelegramLinkBtn');
    
    if (!container || !addBtn) return;
    
    const existingLinks = container.querySelectorAll('.telegram-link-item');
    if (existingLinks.length >= 5) {
        addBtn.style.display = 'none';
    } else {
        addBtn.style.display = 'inline-block';
    }
}

function getTelegramLinksData() {
    const container = document.getElementById('telegramLinksContainer');
    if (!container) return [];
    
    const linkItems = container.querySelectorAll('.telegram-link-item');
    const links = [];
    
    linkItems.forEach(item => {
        const nameInput = item.querySelector('.telegram-link-name');
        const urlInput = item.querySelector('.telegram-link-url');
        
        const name = nameInput ? nameInput.value.trim() : '';
        const url = urlInput ? urlInput.value.trim() : '';
        
        if (name && url) {
            if (url.startsWith('https://t.me/') || url.startsWith('https://telegram.me/')) {
                links.push({ name, url });
            }
        }
    });
    
    return links;
}

let currentSelectedFiles = [];
let keptExistingBanners = [];

function updateStoreLogosAndBrand(store) {
    if (!store) return;
    
    const sidebarStoreLogo = document.getElementById('sidebarStoreLogo');
    const sidebarDefaultIcon = document.getElementById('sidebarDefaultIcon');
    const sidebarStoreName = document.getElementById('sidebarStoreName');
    const mainHeaderStoreLogo = document.getElementById('mainHeaderStoreLogo');
    const mobileHeaderStoreLogo = document.getElementById('mobileHeaderStoreLogo');
    const mobileHeaderTitle = document.getElementById('mobileHeaderTitle');

    if (store.name) {
        if (sidebarStoreName) sidebarStoreName.textContent = store.name;
        if (mobileHeaderTitle) mobileHeaderTitle.textContent = store.name;
    }

    if (store.logo && store.logo.trim() !== '') {
        const logoSrc = getLogoImageUrl(store.logo);
        if (sidebarStoreLogo) {
            sidebarStoreLogo.src = logoSrc;
            sidebarStoreLogo.style.display = 'block';
        }
        if (sidebarDefaultIcon) {
            sidebarDefaultIcon.style.display = 'none';
        }
        if (mainHeaderStoreLogo) {
            mainHeaderStoreLogo.src = logoSrc;
            mainHeaderStoreLogo.style.display = 'inline-block';
        }
        if (mobileHeaderStoreLogo) {
            mobileHeaderStoreLogo.src = logoSrc;
            mobileHeaderStoreLogo.style.display = 'inline-block';
        }
    } else {
        if (sidebarStoreLogo) {
            sidebarStoreLogo.src = '';
            sidebarStoreLogo.style.display = 'none';
        }
        if (sidebarDefaultIcon) {
            sidebarDefaultIcon.style.display = 'inline-block';
        }
        if (mainHeaderStoreLogo) {
            mainHeaderStoreLogo.style.display = 'none';
        }
        if (mobileHeaderStoreLogo) {
            mobileHeaderStoreLogo.style.display = 'none';
        }
    }
}

function initializeBannerPreview() {
    const bannerInput = document.getElementById('storeBanner');
    const removeStoreBannerCheckbox = document.getElementById('removeStoreBanner');
    
    if (!bannerInput || !removeStoreBannerCheckbox) return;
    
    const newBannerInput = bannerInput.cloneNode(true);
    bannerInput.parentNode.replaceChild(newBannerInput, bannerInput);
    
    const newRemoveCheckbox = removeStoreBannerCheckbox.cloneNode(true);
    removeStoreBannerCheckbox.parentNode.replaceChild(newRemoveCheckbox, removeStoreBannerCheckbox);
    
    const freshBannerInput = document.getElementById('storeBanner');
    const freshRemoveCheckbox = document.getElementById('removeStoreBanner');
    
    freshRemoveCheckbox.addEventListener('change', function() {
        if (this.checked) {
            keptExistingBanners = [];
            currentSelectedFiles = [];
            updateFileInput([], freshBannerInput);
            
            const currentBannersPreview = document.getElementById('currentBannersPreview');
            if (currentBannersPreview) {
                currentBannersPreview.innerHTML = `
                    <div class="text-center py-6 text-gray-500 border-2 border-dashed border-red-300 rounded-lg bg-red-50 col-span-1 sm:col-span-2 md:col-span-3">
                        <i class="fas fa-trash text-2xl mb-1 text-red-400"></i>
                        <p class="text-xs font-semibold text-red-600">All banners will be removed</p>
                        <p class="text-xs text-red-500 mt-0.5">Save changes to confirm banner removal</p>
                    </div>
                `;
            }
        } else {
            if (currentStore && currentStore.banner && currentStore.banner.length > 0) {
                keptExistingBanners = [...currentStore.banner];
            } else {
                keptExistingBanners = [];
            }
            renderUnifiedBannersPreview();
        }
    });
    
    freshBannerInput.addEventListener('change', function(e) {
        const files = Array.from(e.target.files);
        if (freshRemoveCheckbox.checked) {
            freshRemoveCheckbox.checked = false;
        }
        
        const totalUsed = keptExistingBanners.length + currentSelectedFiles.length;
        const slotsLeft = Math.max(0, 3 - totalUsed);
        
        if (slotsLeft === 0) {
            if (window.showMessageModal) {
                showMessageModal('Maximum Reached', 'You already have 3 banners. Please remove one if you want to add a different banner.', false);
            } else {
                alert('Maximum 3 banners reached. Remove one first to add another.');
            }
            updateFileInput(currentSelectedFiles, freshBannerInput);
            return;
        }
        
        files.slice(0, slotsLeft).forEach(file => {
            const exists = currentSelectedFiles.some(f => f.name === file.name && f.size === file.size);
            if (!exists) {
                currentSelectedFiles.push(file);
            }
        });
        
        updateFileInput(currentSelectedFiles, freshBannerInput);
        renderUnifiedBannersPreview();
    });
}

function updateFileInput(files, fileInput) {
    if (!fileInput) return;
    const dataTransfer = new DataTransfer();
    files.forEach(file => {
        dataTransfer.items.add(file);
    });
    fileInput.files = dataTransfer.files;
}

function renderUnifiedBannersPreview() {
    const currentBannersPreview = document.getElementById('currentBannersPreview');
    const removeBannerContainer = document.getElementById('removeBannerContainer');
    const bannerInput = document.getElementById('storeBanner');
    
    if (!currentBannersPreview) return;
    currentBannersPreview.innerHTML = '';
    
    const totalCount = keptExistingBanners.length + currentSelectedFiles.length;
    
    if (totalCount === 0) {
        currentBannersPreview.innerHTML = `
            <div class="text-center py-6 text-gray-500 border-2 border-dashed border-gray-300 rounded-lg bg-gray-50 col-span-1 sm:col-span-2 md:col-span-3">
                <i class="fas fa-image text-2xl mb-1 text-gray-300"></i>
                <p class="text-xs font-semibold">No banners uploaded</p>
                <p class="text-xs text-gray-400">Upload up to 3 banners to display on your menu</p>
            </div>
        `;
        if (removeBannerContainer) removeBannerContainer.style.display = 'none';
        return;
    }
    
    if (removeBannerContainer) {
        removeBannerContainer.style.display = 'block';
    }
    
    // 1. Render kept existing banners
    keptExistingBanners.forEach((url, index) => {
        const bannerDiv = document.createElement('div');
        bannerDiv.className = 'relative group banner-preview';
        bannerDiv.innerHTML = `
            <div class="relative overflow-hidden rounded-lg border-2 border-gray-200 bg-white h-32">
                <img src="${getOptimizedImageUrl(url)}" alt="Banner ${index + 1}" 
                     class="w-full h-full object-cover rounded-lg transition-transform duration-300 group-hover:scale-105">
                <div class="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-10 transition-all duration-300"></div>
                <div class="absolute top-2 right-2">
                    <button type="button" class="remove-existing-banner bg-red-500 hover:bg-red-600 text-white rounded-full w-6 h-6 text-xs flex items-center justify-center shadow-md transition duration-200 cursor-pointer"
                            data-index="${index}" title="Delete this banner">
                        <i class="fas fa-times text-[10px]"></i>
                    </button>
                </div>
                <div class="absolute bottom-2 left-2 bg-black bg-opacity-70 text-white text-xs px-2 py-0.5 rounded font-bold">
                    Banner ${index + 1}
                </div>
                <div class="absolute top-2 left-2 bg-gray-700 bg-opacity-80 text-white text-[10px] px-1.5 py-0.5 rounded font-medium">
                    Saved
                </div>
            </div>
        `;
        currentBannersPreview.appendChild(bannerDiv);
        
        const removeBtn = bannerDiv.querySelector('.remove-existing-banner');
        removeBtn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const idx = parseInt(this.dataset.index);
            keptExistingBanners.splice(idx, 1);
            renderUnifiedBannersPreview();
        });
    });
    
    // 2. Render newly selected files
    currentSelectedFiles.forEach((file, index) => {
        const previewDiv = document.createElement('div');
        previewDiv.className = 'relative group banner-preview';
        const displayIndex = keptExistingBanners.length + index + 1;
        previewDiv.innerHTML = `
            <div class="relative overflow-hidden rounded-lg border-2 border-dashed border-blue-400 bg-gray-50 h-32 flex items-center justify-center">
                <img src="" alt="New Banner ${displayIndex}" 
                     class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105">
                <div class="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-10 transition-all duration-300"></div>
                <div class="absolute top-2 right-2">
                    <button type="button" class="remove-new-banner bg-red-500 hover:bg-red-600 text-white rounded-full w-6 h-6 text-xs flex items-center justify-center shadow-md transition duration-200 cursor-pointer"
                            data-index="${index}" title="Remove this new banner">
                        <i class="fas fa-times text-[10px]"></i>
                    </button>
                </div>
                <div class="absolute bottom-2 left-2 bg-black bg-opacity-70 text-white text-xs px-2 py-0.5 rounded font-bold">
                    Banner ${displayIndex}
                </div>
                <div class="absolute top-2 left-2 bg-blue-600 text-white text-[10px] px-1.5 py-0.5 rounded font-medium truncate max-w-[65%]">
                    New: ${file.name}
                </div>
            </div>
        `;
        currentBannersPreview.appendChild(previewDiv);
        
        const img = previewDiv.querySelector('img');
        const reader = new FileReader();
        reader.onload = function(e) {
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
        
        const removeBtn = previewDiv.querySelector('.remove-new-banner');
        removeBtn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const idx = parseInt(this.dataset.index);
            currentSelectedFiles.splice(idx, 1);
            updateFileInput(currentSelectedFiles, bannerInput);
            renderUnifiedBannersPreview();
        });
    });
    
    // 3. Counter banner status indicator
    const counterDiv = document.createElement('div');
    counterDiv.className = 'col-span-1 sm:col-span-2 md:col-span-3 text-center text-xs text-gray-600 mt-2 flex items-center justify-center gap-2';
    const slotsAvailable = 3 - totalCount;
    counterDiv.innerHTML = `
        <span class="font-bold text-blue-600">${totalCount} of 3 banners used</span>
        ${slotsAvailable > 0 ? 
            `<span class="text-green-600 font-medium">(You can add ${slotsAvailable} more banner${slotsAvailable > 1 ? 's' : ''})</span>` : 
            `<span class="text-amber-600 font-semibold">(Maximum 3 banners reached)</span>`
        }
    `;
    currentBannersPreview.appendChild(counterDiv);
}

function updateCurrentBannersDisplay(banners) {
    keptExistingBanners = Array.isArray(banners) ? [...banners] : [];
    currentSelectedFiles = [];
    const bannerInput = document.getElementById('storeBanner');
    if (bannerInput) updateFileInput([], bannerInput);
    renderUnifiedBannersPreview();
}

function setActiveUserForAdminPage() {
    try {
        const userData = window.getStoredUserData ? window.getStoredUserData() : null;
        
        if (!userData) {
            return null;
        }
        
        const adminNameElement = document.getElementById('adminName');
        if (adminNameElement && userData) {
            if (userData.role === 'superadmin') {
                adminNameElement.innerHTML = `${userData.name} <span class="bg-purple-600 text-white text-xs px-2 py-1 rounded-full ml-2">Superadmin</span>`;
            } else {
                adminNameElement.textContent = userData.name;
            }
        }
        
        return userData;
    } catch (error) {
        return null;
    }
}

function waitForAuth() {
    return new Promise((resolve) => {
        let attempts = 0;
        const maxAttempts = 50;
        
        function checkAuth() {
            attempts++;
            const token = window.getStoredToken ? window.getStoredToken('admin') : null;
            const userData = window.getStoredUserData ? window.getStoredUserData() : null;
            
            if (token && userData) {
                resolve(true);
                return;
            }
            
            if (attempts >= maxAttempts) {
                resolve(false);
                return;
            }
            
            setTimeout(checkAuth, 100);
        }
        
        checkAuth();
    });
}

document.addEventListener('DOMContentLoaded', async function() {
    try {
        initializeMobileMenu();
        
        await waitForAuth();
        
        await initializeAdminDashboard();
        
    } catch (error) {
        showNotification('Error loading dashboard: ' + error.message, 'error');
    }
});

async function initializeAdminDashboard() {
    try {
        const isAuthenticated = await waitForAuth();
        
        if (!isAuthenticated) {
            return;
        }
        
        const userData = window.getStoredUserData ? window.getStoredUserData() : null;
        
        updateAdminHeader();
        
        if (userData && userData.role === 'superadmin') {
            await loadSuperadminData();
        } else {
            await loadAdminData();
        }
        
        initializeEventListeners();
        
    } catch (error) {
        showMessageModal('Error', `Initialization failed: ${error.message}`, true);
    }
}

async function loadAdminData() {
    try {
        await Promise.all([
            fetchStoreDetails(),
            fetchCategories(),
            fetchProductsForDisplay()
        ]);
        
        await updateDashboardOverview();
        await initializeWallpaperSelection();
    } catch (error) {
        throw error;
    }
}

async function loadSuperadminData() {
    try {
        await Promise.all([
            fetchStoreDetails(),
            fetchCategories(),
            fetchProductsForDisplay()
        ]);
        
        await updateDashboardOverview();
        
        const dashboardHeader = document.querySelector('h1');
        if (dashboardHeader) {
            const badge = document.createElement('span');
            badge.className = 'ml-2 bg-purple-600 text-white text-xs px-2 py-1 rounded-full';
            badge.textContent = 'Superadmin Mode';
            dashboardHeader.appendChild(badge);
        }
        
    } catch (error) {
        throw error;
    }
}

function updateAdminHeader() {
    const adminNameElement = document.getElementById('adminName');
    const userData = window.getStoredUserData ? window.getStoredUserData() : null;
    
    if (adminNameElement && userData) {
        if (userData.role === 'superadmin') {
            adminNameElement.innerHTML = `${userData.name} <span class="bg-purple-600 text-white text-xs px-2 py-1 rounded-full ml-2">Superadmin</span>`;
        } else {
            adminNameElement.textContent = userData.name;
        }
    }
}

async function initializeWallpaperSelection() {
    try {
        wallpaperSelection = {
            currentContainer: document.getElementById('currentWallpaperContainer'),
            currentPreview: document.getElementById('currentWallpaperPreview'),
            noWallpaperText: document.getElementById('noWallpaperText'),
            loading: document.getElementById('wallpapersLoading'),
            grid: document.getElementById('wallpapersGrid'),
            noWallpapersMessage: document.getElementById('noWallpapersMessage'),
            removeWallpaperBtn: document.getElementById('removeWallpaperBtn')
        };

        if (!wallpaperSelection.currentContainer) {
            return;
        }

        await loadAvailableWallpapers();
        updateCurrentWallpaperDisplay();
        
    } catch (error) {
        showMessageModal('Error', `Error initializing wallpaper selection: ${error.message}`, true);
    }
}

function updateCurrentWallpaperDisplay() {
    if (!currentStore || !wallpaperSelection.currentContainer) return;
    
    const currentWallpaper = currentStore.wallpaperUrl;
    const removeBtn = wallpaperSelection.removeWallpaperBtn;
    
    if (currentWallpaper && currentWallpaper.trim() !== '') {
        if (wallpaperSelection.currentPreview) {
            wallpaperSelection.currentPreview.src = currentWallpaper;
            wallpaperSelection.currentPreview.classList.remove('hidden');
        }
        if (wallpaperSelection.noWallpaperText) {
            wallpaperSelection.noWallpaperText.classList.add('hidden');
        }
        if (removeBtn) {
            removeBtn.classList.remove('hidden');
        }
    } else {
        if (wallpaperSelection.currentPreview) {
            wallpaperSelection.currentPreview.classList.add('hidden');
        }
        if (wallpaperSelection.noWallpaperText) {
            wallpaperSelection.noWallpaperText.classList.remove('hidden');
        }
        if (removeBtn) {
            removeBtn.classList.add('hidden');
        }
    }
}

async function loadAvailableWallpapers() {
    if (!wallpaperSelection.loading || !wallpaperSelection.grid) return;
    
    wallpaperSelection.loading.classList.remove('hidden');
    if (wallpaperSelection.grid) wallpaperSelection.grid.classList.add('hidden');
    if (wallpaperSelection.noWallpapersMessage) wallpaperSelection.noWallpapersMessage.classList.add('hidden');
    
    try {
        const token = window.getStoredToken ? window.getStoredToken('admin') : null;
        const directToken = localStorage.getItem('adminToken');
        const anyToken = localStorage.getItem('token');
        
        const finalToken = token || directToken || anyToken;
        
        if (!finalToken) {
            throw new Error('No authentication token found. Please log in again.');
        }

        const response = await fetch('/api/wallpapers', {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${finalToken}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        const wallpapers = data.wallpapers || data || [];
        
        renderWallpapersSelection(wallpapers);
        
    } catch (error) {
        if (wallpaperSelection.loading) wallpaperSelection.loading.classList.add('hidden');
        if (wallpaperSelection.noWallpapersMessage) {
            wallpaperSelection.noWallpapersMessage.classList.remove('hidden');
            wallpaperSelection.noWallpapersMessage.innerHTML = `
                <div class="text-center py-8 text-red-500">
                    <i class="fas fa-exclamation-triangle text-3xl mb-3"></i>
                    <p class="text-lg font-semibold">Failed to load wallpapers</p>
                    <p class="text-sm">${error.message}</p>
                    <button onclick="loadAvailableWallpapers()" class="mt-4 bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded transition duration-200">
                        <i class="fas fa-redo mr-2"></i>Try Again
                    </button>
                </div>
            `;
        }
    }
}

function renderWallpapersSelection(wallpapers) {
    const grid = wallpaperSelection.grid;
    const loading = wallpaperSelection.loading;
    const noWallpapers = wallpaperSelection.noWallpapersMessage;
    
    if (!grid || !loading || !noWallpapers) return;
    
    loading.classList.add('hidden');
    
    if (wallpapers.length === 0) {
        noWallpapers.classList.remove('hidden');
        noWallpapers.innerHTML = `
            <div class="text-center py-12 text-gray-500">
                <i class="fas fa-image text-5xl mb-4 text-gray-300"></i>
                <p class="text-xl font-semibold mb-2">No wallpapers available</p>
                <p class="text-gray-600">Contact superadmin to upload wallpapers</p>
            </div>
        `;
        return;
    }
    
    grid.innerHTML = '';
    grid.classList.remove('hidden');
    
    const currentWallpaperUrl = currentStore ? currentStore.wallpaperUrl : '';
    
    wallpapers.forEach(wallpaper => {
        const isSelected = currentWallpaperUrl === wallpaper.imageUrl;
        
        const card = document.createElement('div');
        card.className = `wallpaper-card bg-white rounded-xl shadow-lg border-2 overflow-hidden hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1 cursor-pointer ${
            isSelected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200 hover:border-blue-300'
        }`;
        card.dataset.wallpaperId = wallpaper._id;
        card.dataset.wallpaperUrl = wallpaper.imageUrl;
        card.dataset.wallpaperName = wallpaper.name;
        
        card.innerHTML = `
            <div class="relative group">
                <img src="${wallpaper.imageUrl}" alt="${wallpaper.name}" 
                     class="wallpaper-image w-full h-48 object-cover transition-transform duration-300 group-hover:scale-105">
                <div class="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-10 transition-all duration-300"></div>
                ${isSelected ? `
                    <div class="absolute top-3 right-3 bg-blue-500 text-white text-xs px-3 py-1 rounded-full font-semibold shadow-lg">
                        <i class="fas fa-check mr-1"></i>Selected
                    </div>
                ` : ''}
                <div class="absolute bottom-3 left-3 right-3">
                    <span class="bg-gradient-to-r from-black to-transparent text-white text-sm font-medium px-3 py-1 rounded-full backdrop-blur-sm">
                        ${wallpaper.name}
                    </span>
                </div>
            </div>
            <div class="p-4">
                <div class="flex items-center justify-between mb-3">
                    <p class="text-xs text-gray-500">
                        <i class="fas fa-user mr-1"></i>
                        ${wallpaper.uploadedBy?.name || 'Superadmin'}
                    </p>
                    <span class="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
                        HD Wallpaper
                    </span>
                </div>
                <div class="flex space-x-2">
                    <button class="preview-wallpaper-btn flex-1 bg-gray-600 hover:bg-gray-700 text-white text-sm font-medium py-2 px-3 rounded-lg transition duration-200 flex items-center justify-center">
                        <i class="fas fa-eye mr-2"></i>Preview
                    </button>
                    <button class="select-wallpaper-btn flex-1 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2 px-3 rounded-lg transition duration-200 flex items-center justify-center ${isSelected ? 'opacity-50 cursor-not-allowed' : ''}"
                            ${isSelected ? 'disabled' : ''}>
                        <i class="fas fa-check mr-2"></i>${isSelected ? 'Selected' : 'Select'}
                    </button>
                </div>
            </div>
        `;
        grid.appendChild(card);
    });
    
    setupWallpaperEventListeners();
}

function setupWallpaperEventListeners() {
    const grid = wallpaperSelection.grid;
    if (!grid) return;
    
    grid.removeEventListener('click', handleWallpaperGridClick);
    
    grid.addEventListener('click', handleWallpaperGridClick);
}

function handleWallpaperGridClick(event) {
    const target = event.target;
    
    if (target.classList.contains('preview-wallpaper-btn') || target.closest('.preview-wallpaper-btn')) {
        const card = target.closest('.wallpaper-card');
        if (card) {
            const imageUrl = card.dataset.wallpaperUrl;
            const name = card.dataset.wallpaperName;
            previewWallpaperInModal(imageUrl, name);
        }
        return;
    }
    
    if (target.classList.contains('select-wallpaper-btn') || target.closest('.select-wallpaper-btn')) {
        const card = target.closest('.wallpaper-card');
        if (card) {
            const wallpaperId = card.dataset.wallpaperId;
            const wallpaperUrl = card.dataset.wallpaperUrl;
            const wallpaperName = card.dataset.wallpaperName;
            
            const isSelected = card.querySelector('.select-wallpaper-btn').disabled;
            if (!isSelected) {
                selectWallpaper(wallpaperId, wallpaperUrl, wallpaperName);
            }
        }
        return;
    }
    
    if (target.classList.contains('wallpaper-image')) {
        const card = target.closest('.wallpaper-card');
        if (card) {
            const imageUrl = card.dataset.wallpaperUrl;
            const name = card.dataset.wallpaperName;
            previewWallpaperInModal(imageUrl, name);
        }
        return;
    }
}

function previewWallpaperInModal(imageUrl, name) {
    const existingModal = document.querySelector('.wallpaper-preview-modal');
    if (existingModal) {
        existingModal.remove();
    }
    
    const modal = document.createElement('div');
    modal.className = 'wallpaper-preview-modal fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-50 p-4';
    modal.innerHTML = `
        <div class="bg-white rounded-2xl max-w-6xl max-h-[90vh] w-full overflow-hidden shadow-2xl">
            <div class="p-6 border-b border-gray-200 flex justify-between items-center bg-gradient-to-r from-blue-600 to-purple-600 text-white">
                <h3 class="text-2xl font-bold">${name}</h3>
                <button onclick="closeWallpaperPreviewModal()" 
                        class="text-white hover:text-gray-200 text-2xl transition duration-200">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div class="p-8 flex justify-center items-center bg-gray-100">
                <img src="${imageUrl}" alt="${name}" 
                     class="max-w-full max-h-[70vh] object-contain rounded-lg shadow-lg">
            </div>
            <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-between items-center">
                <div class="text-sm text-gray-600">
                    <i class="fas fa-info-circle mr-2"></i>
                    Click outside to close
                </div>
                <button onclick="closeWallpaperPreviewModal()" 
                        class="bg-gray-600 hover:bg-gray-700 text-white font-medium py-3 px-8 rounded-xl transition duration-200 flex items-center">
                    <i class="fas fa-times mr-2"></i>Close Preview
                </button>
            </div>
        </div>
    `;
    
    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            closeWallpaperPreviewModal();
        }
    });
    
    document.body.appendChild(modal);
    document.body.style.overflow = 'hidden';
}

function closeWallpaperPreviewModal() {
    const modal = document.querySelector('.wallpaper-preview-modal');
    if (modal) {
        modal.remove();
        document.body.style.overflow = '';
    }
}

async function selectWallpaper(wallpaperId, wallpaperUrl, wallpaperName) {
    try {
        if (!currentStore || !currentStore._id) {
            showMessageModal('Error', 'Store information not loaded. Please refresh the page.', true);
            return;
        }
        
        const response = await apiRequest(`/stores/${currentStore._id}/wallpaper`, 'PATCH', {
            wallpaperUrl: wallpaperUrl
        }, true);
        
        showMessageModal('Success', `Wallpaper "${wallpaperName}" selected successfully! It will appear on your menu page.`, false);
        
        if (currentStore) {
            currentStore.wallpaperUrl = wallpaperUrl;
        }
        
        updateCurrentWallpaperDisplay();
        await loadAvailableWallpapers();
        
    } catch (error) {
        showMessageModal('Error', `Failed to select wallpaper: ${error.message}`, true);
    }
}

async function removeCurrentWallpaper() {
    try {
        if (!currentStore || !currentStore._id) {
            showMessageModal('Error', 'Store information not loaded. Please refresh the page.', true);
            return;
        }
        
        if (!confirm('Are you sure you want to remove the current wallpaper? The menu page will use the default background.')) {
            return;
        }
        
        const response = await apiRequest(`/stores/${currentStore._id}/wallpaper`, 'PATCH', {
            wallpaperUrl: ''
        }, true);
        
        showMessageModal('Success', 'Wallpaper removed successfully! The menu page will now use the default background.', false);
        
        if (currentStore) {
            currentStore.wallpaperUrl = '';
        }
        
        updateCurrentWallpaperDisplay();
        await loadAvailableWallpapers();
        
    } catch (error) {
        showMessageModal('Error', `Failed to remove wallpaper: ${error.message}`, true);
    }
}

async function fetchStoreDetails() {
    const copyMessage = document.getElementById('copyMessage');
    clearMessage(copyMessage);
    try {
        currentStore = await apiRequest('/stores/my-store', 'GET', null, true);
        
        if (currentStore && currentStore._id) {
            const storeNameInput = document.getElementById('storeName');
            const storeAddressInput = document.getElementById('storeAddress');
            const storePhoneInput = document.getElementById('storePhone');
            const storeDescriptionInput = document.getElementById('storeDescription');
            const storeFacebookInput = document.getElementById('storeFacebook');
            const storeTikTokInput = document.getElementById('storeTikTok');
            const storeWebsiteInput = document.getElementById('storeWebsite');
            const currentLogoImg = document.getElementById('currentLogo');
            const removeLogoContainer = document.getElementById('removeLogoContainer');
            const removeStoreLogoCheckbox = document.getElementById('removeStoreLogo');
            const currentBannersPreview = document.getElementById('currentBannersPreview');
            const removeBannerContainer = document.getElementById('removeBannerContainer');
            const removeStoreBannerCheckbox = document.getElementById('removeStoreBanner');
            const qrCodeContainer = document.getElementById('qrCodeContainer');
            const downloadQrBtn = document.getElementById('downloadQrBtn');
            const publicMenuLinkInput = document.getElementById('publicMenuLink');
            const copyMenuLinkBtn = document.getElementById('copyMenuLinkBtn');

            storeNameInput.value = currentStore.name;
            storeAddressInput.value = currentStore.address || '';
            storePhoneInput.value = currentStore.phone || '';
            storeDescriptionInput.value = currentStore.description || '';
            storeFacebookInput.value = currentStore.facebookUrl || '';
            storeTikTokInput.value = currentStore.tiktokUrl || '';
            storeWebsiteInput.value = currentStore.websiteUrl || '';

            initializeTelegramLinks();

            if (currentStore.logo) {
                currentLogoImg.src = currentStore.logo;
                currentLogoImg.style.display = 'block';
                removeLogoContainer.style.display = 'block';
                removeStoreLogoCheckbox.checked = false;
            } else {
                currentLogoImg.src = '';
                currentLogoImg.style.display = 'none';
                removeLogoContainer.style.display = 'none';
                removeStoreLogoCheckbox.checked = false;
            }

            updateStoreLogosAndBrand(currentStore);

            if (currentBannersPreview && removeBannerContainer) {
                updateCurrentBannersDisplay(currentStore.banner || []);
            }

            if (currentStore.slug) {
                const publicMenuUrl = `${window.location.origin}/menu/${currentStore.slug}`;
                const qrCanvas = window.generateQRCode(publicMenuUrl, qrCodeContainer, 256);
                if (qrCanvas) {
                    downloadQrBtn.style.display = 'inline-block';
                    downloadQrBtn.onclick = () => {
                        window.downloadCanvasAsPNG(qrCanvas, `${currentStore.name}_menu_qr.png`);
                    };
                }

                publicMenuLinkInput.value = publicMenuUrl;
                copyMenuLinkBtn.style.display = 'inline-block';

            } else {
                qrCodeContainer.innerHTML = '<p class="text-gray-500">Save store info to generate QR.</p>';
                downloadQrBtn.style.display = 'none';
                publicMenuLinkInput.value = 'Link will appear here after saving store info.';
                copyMenuLinkBtn.style.display = 'none';
            }
            return currentStore;
        } else {
            throw new Error('Invalid store data received');
        }
    } catch (error) {
        if (error.message.includes('Authentication') || error.message.includes('401')) {
            return null;
        }
        
        showMessageModal('Error', `Error fetching store details: ${error.message}`, true);
        const currentLogoImg = document.getElementById('currentLogo');
        const removeLogoContainer = document.getElementById('removeLogoContainer');
        const currentBannersPreview = document.getElementById('currentBannersPreview');
        const removeBannerContainer = document.getElementById('removeBannerContainer');
        const qrCodeContainer = document.getElementById('qrCodeContainer');
        const downloadQrBtn = document.getElementById('downloadQrBtn');
        const publicMenuLinkInput = document.getElementById('publicMenuLink');
        const copyMenuLinkBtn = document.getElementById('copyMenuLinkBtn');

        currentLogoImg.src = '';
        currentLogoImg.style.display = 'none';
        removeLogoContainer.style.display = 'none';
        currentBannersPreview.innerHTML = '';
        removeBannerContainer.style.display = 'none';
        qrCodeContainer.innerHTML = '<p class="text-gray-500">Failed to load QR code.</p>';
        downloadQrBtn.style.display = 'none';
        publicMenuLinkInput.value = 'Failed to load menu link.';
        copyMenuLinkBtn.style.display = 'none';
        return null;
    }
}

function renderCategoriesTable() {
    const categoryListTableBody = document.getElementById('categoryList');
    if (!categoryListTableBody) return;

    const filtered = allStoreCategories.filter(cat => {
        if (!categorySearchTerm) return true;
        return cat && cat.name && cat.name.toLowerCase().includes(categorySearchTerm.toLowerCase());
    });

    const total = filtered.length;
    const pages = Math.ceil(total / categoriesPerPage) || 1;

    if (currentCategoryPage > pages) currentCategoryPage = pages;
    if (currentCategoryPage < 1) currentCategoryPage = 1;

    categoryListTableBody.innerHTML = '';

    if (total === 0) {
        if (categorySearchTerm) {
            categoryListTableBody.innerHTML = `<tr><td colspan="2" class="text-center py-4 text-gray-500">No categories found matching "${categorySearchTerm}".</td></tr>`;
        } else {
            categoryListTableBody.innerHTML = '<tr><td colspan="2" class="text-center py-4 text-gray-500">No categories added yet.</td></tr>';
        }
        updateCategoryPaginationControls(0, 1, 1);
        return;
    }

    const startIndex = (currentCategoryPage - 1) * categoriesPerPage;
    const endIndex = Math.min(startIndex + categoriesPerPage, total);
    const pageCategories = filtered.slice(startIndex, endIndex);

    pageCategories.forEach(category => {
        const row = categoryListTableBody.insertRow();
        row.innerHTML = `
            <td class="py-2.5 px-4 border-b border-gray-200 font-medium text-gray-800">${category.name}</td>
            <td class="py-2.5 px-4 border-b border-gray-200">
                <button data-id="${category._id}" data-name="${category.name}" class="edit-category-btn bg-yellow-500 hover:bg-yellow-600 text-white text-xs font-bold py-1 px-2.5 rounded mr-2 transition duration-200">Edit</button>
                <button data-id="${category._id}" class="delete-category-btn bg-red-600 hover:bg-red-700 text-white text-xs font-bold py-1 px-2.5 rounded transition duration-200">Delete</button>
            </td>
        `;
    });

    categoryListTableBody.querySelectorAll('.edit-category-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            openEditCategoryModal(e.target.dataset.id, e.target.dataset.name);
        });
    });

    categoryListTableBody.querySelectorAll('.delete-category-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const categoryIdToDelete = e.target.dataset.id;
            const categoryName = e.target.closest('tr').querySelector('td:first-child').textContent;
            
            showConfirmationModal(
                'Confirm Deletion',
                `Are you sure you want to delete the category "${categoryName}"? Products in this category will become uncategorized.`,
                () => deleteCategory(categoryIdToDelete)
            );
        });
    });

    updateCategoryPaginationControls(total, currentCategoryPage, pages);
}

async function fetchCategories() {
    const categoryListTableBody = document.getElementById('categoryList');
    const productCategorySelect = document.getElementById('productCategory');
    const editProductCategorySelect = document.getElementById('editProductCategory');
    const productFilterCategorySelect = document.getElementById('productFilterCategory');

    if (categoryListTableBody && allStoreCategories.length === 0) {
        categoryListTableBody.innerHTML = '<tr><td colspan="2" class="text-center py-4 text-gray-500">Loading categories...</td></tr>';
    }
    
    try {
        const categories = await apiRequest('/categories/my-store', 'GET', null, true);
        allStoreCategories = Array.isArray(categories) ? categories : [];

        if (productCategorySelect) {
            productCategorySelect.innerHTML = '<option value="">Select a Category</option>';
            productCategorySelect.disabled = false;
        }
        if (editProductCategorySelect) {
            editProductCategorySelect.innerHTML = '';
            editProductCategorySelect.disabled = false;
        }
        if (productFilterCategorySelect) {
            productFilterCategorySelect.innerHTML = '<option value="all">All Categories</option>';
            productFilterCategorySelect.disabled = false;
        }

        allStoreCategories.forEach(category => {
            if (productCategorySelect) {
                const optionAdd = document.createElement('option');
                optionAdd.value = category._id;
                optionAdd.textContent = category.name;
                productCategorySelect.appendChild(optionAdd);
            }

            if (editProductCategorySelect) {
                const optionEdit = document.createElement('option');
                optionEdit.value = category._id;
                optionEdit.textContent = category.name;
                editProductCategorySelect.appendChild(optionEdit);
            }

            if (productFilterCategorySelect) {
                const optionFilter = document.createElement('option');
                optionFilter.value = category._id;
                optionFilter.textContent = category.name;
                productFilterCategorySelect.appendChild(optionFilter);
            }
        });

        if (productFilterCategorySelect) {
            const currentFilterValue = productFilterCategorySelect.dataset.currentFilter || 'all';
            productFilterCategorySelect.value = currentFilterValue;
        }

        renderCategoriesTable();

    } catch (error) {
        showMessageModal('Error', `Error fetching categories: ${error.message}`, true);
        if (categoryListTableBody) {
            categoryListTableBody.innerHTML = '<tr><td colspan="2" class="text-center py-4 text-gray-500">Failed to load categories.</td></tr>';
        }
    }
}

function openEditCategoryModal(id, name) {
    const editCategoryModal = document.getElementById('editCategoryModal');
    const editCategoryIdInput = document.getElementById('editCategoryId');
    const editCategoryNameInput = document.getElementById('editCategoryName');

    editCategoryIdInput.value = id;
    editCategoryNameInput.value = name;
    editCategoryModal.classList.remove('hidden');
}

async function deleteCategory(id) {
    try {
        await apiRequest(`/categories/${id}`, 'DELETE', { confirmDelete: true }, true);
        showMessageModal('Success', 'Category deleted successfully!', false);
        await fetchCategories();
        await fetchProductsForDisplay();
        updateDashboardOverview();
    } catch (error) {
        showMessageModal('Error', `Error deleting category: ${error.message}`, true);
    }
}

async function fetchProductsForDisplay(categoryId = 'all', searchTerm = '') {
    const productListTableBody = document.getElementById('productListTableBody');
    
    if (!productListTableBody) {
        return;
    }
    
    productListTableBody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-gray-500">Loading products...</td></tr>';
    
    try {
        let url = '/products/my-store';
        const queryParams = new URLSearchParams();

        if (categoryId && categoryId !== 'all') {
            queryParams.append('category', categoryId);
        }
        if (searchTerm) {
            queryParams.append('search', searchTerm);
        }

        queryParams.append('page', currentPage);
        queryParams.append('limit', productsPerPage);

        if (queryParams.toString()) {
            url += `?${queryParams.toString()}`;
        }
        
        const response = await apiRequest(url, 'GET', null, true);
        
        const products = response.products || [];
        const pagination = response.pagination;

        renderProductsTable(products);
        
        if (pagination) {
            updatePaginationControls(pagination);
        } else {
            const total = products.length;
            updatePaginationControls({
                page: currentPage,
                limit: productsPerPage,
                total: total,
                pages: Math.ceil(total / productsPerPage)
            });
        }

    } catch (error) {
        showMessageModal('Error', `Error fetching products: ${error.message}`, true);
        
        if (productListTableBody) {
            productListTableBody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-gray-500">Failed to load products.</td></tr>';
        }
        
        clearPaginationControls();
    }
}

function showSection(sectionId) {
    const allSections = document.querySelectorAll('main section[id$="-section"]');
    
    allSections.forEach(section => {
        section.classList.add('hidden');
    });
    
    const targetSection = document.getElementById(sectionId);
    if (targetSection) {
        targetSection.classList.remove('hidden');
        const mainArea = document.querySelector('.main-area');
        if (mainArea) {
            mainArea.scrollTop = 0;
        } else {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }
}

function renderProductsTable(products) {
    const productListTableBody = document.getElementById('productListTableBody');
    
    if (!productListTableBody) {
        return;
    }
    
    productListTableBody.innerHTML = '';

    if (products.length === 0) {
        productListTableBody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-gray-500">No products found.</td></tr>';
        return;
    }

    products.forEach(product => {
        const row = productListTableBody.insertRow();
        const displayImage =
            (product.imageUrl && product.imageUrl.trim() !== '' ? getProxiedImageUrl(product.imageUrl) : null) ||
            (product.image && product.image.trim() !== '' ? product.image : null) ||
            `https://placehold.co/300x300?text=No+Img`;

        row.innerHTML = `
            <td class="py-2 px-4 border-b border-gray-200">
                <div class="product-list-image-container cursor-pointer" 
                     data-image="${displayImage}" 
                     data-title="${product.title}" 
                     data-description="${product.description || ''}" 
                     data-price="${product.price || ''}"
                     data-category-id="${product.category ? product.category._id : ''}"
                     data-is-available="${product.isAvailable !== false}">
                    <img src="${getThumbnailImageUrl(displayImage)}" alt="${product.title}" class="product-list-image">
                </div>
            </td>
            <td class="py-2 px-4 border-b border-gray-200">${product.title}</td>
            <td class="py-2 px-4 border-b border-gray-200">${product.category ? product.category.name : 'Uncategorized'}</td>
            <td class="py-2 px-4 border-b border-gray-200">${product.price !== undefined && product.price !== null && product.price !== '' ? product.price : 'N/A'}</td>
            <td class="py-2 px-4 border-b border-gray-200">
                <button data-id="${product._id}" class="edit-product-btn bg-yellow-500 hover:bg-yellow-600 text-white text-xs font-bold py-1 px-2 rounded mr-2 transition duration-300">Edit</button>
                <button data-id="${product._id}" class="delete-product-btn bg-red-600 hover:bg-red-700 text-white text-xs font-bold py-1 px-2 rounded transition duration-300">Delete</button>
            </td>
        `;
    });

    document.querySelectorAll('.edit-product-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const productId = e.target.dataset.id;
            
            const row = e.target.closest('tr');
            if (row) {
                const imageContainer = row.querySelector('.product-list-image-container');
                
                const product = {
                    _id: productId,
                    title: imageContainer.dataset.title,
                    category: { 
                        _id: imageContainer.dataset.categoryId,
                        name: row.cells[2].textContent 
                    },
                    description: imageContainer.dataset.description,
                    price: imageContainer.dataset.price,
                    imageUrl: imageContainer.dataset.image,
                    image: imageContainer.dataset.image,
                    isAvailable: imageContainer.dataset.isAvailable === 'true'
                };
                
                openEditProductModal(product);
            } else {
                showMessageModal('Error', 'Could not find product data.', true);
            }
        });
    });

    document.querySelectorAll('.delete-product-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const productIdToDelete = e.target.dataset.id;
            showConfirmationModal(
                'Confirm Deletion',
                'Are you sure you want to delete this product?',
                () => deleteProduct(productIdToDelete)
            );
        });
    });

    document.querySelectorAll('.product-list-image-container').forEach(container => {
        container.addEventListener('click', (e) => {
            const imageUrl = e.currentTarget.dataset.image;
            const title = e.currentTarget.dataset.title;
            const description = e.currentTarget.dataset.description;
            const price = e.currentTarget.dataset.price;
            openProductImagePopup(imageUrl, title, description, price);
        });
    });
}

function openEditProductModal(product) {
    const editProductModal = document.getElementById('editProductModal');
    const editProductIdInput = document.getElementById('editProductId');
    const editProductNameInput = document.getElementById('editProductName');
    const editProductCategorySelect = document.getElementById('editProductCategory');
    const editProductDescriptionInput = document.getElementById('editProductDescription');
    const editProductPriceInput = document.getElementById('editProductPrice');
    const editProductAvailabilityCheckbox = document.getElementById('editProductAvailabilityCheckbox');
    const editProductImageUrlInput = document.getElementById('editProductImageUrl');
    const currentProductImageImg = document.getElementById('currentProductImage');
    const removeProductImageContainer = document.getElementById('removeProductImageContainer');
    const removeProductImageCheckbox = document.getElementById('removeProductImage');

    editProductIdInput.value = product._id;
    editProductNameInput.value = product.title;
    
    editProductCategorySelect.value = product.category._id || '';
    
    editProductDescriptionInput.value = product.description || '';
    editProductPriceInput.value = product.price !== undefined && product.price !== null ? product.price : '';
    editProductImageUrlInput.value = '';
    editProductAvailabilityCheckbox.checked = product.isAvailable;

    const displayImage = product.image || product.imageUrl || `https://placehold.co/300x300?text=No+Img`;
    
    if (displayImage && !displayImage.includes('placehold.co')) {
        currentProductImageImg.src = displayImage;
        currentProductImageImg.style.display = 'block';
        removeProductImageContainer.style.display = 'block';
        
        currentProductImageImg.dataset.originalImage = displayImage;
    } else {
        currentProductImageImg.src = 'https://placehold.co/300x300?text=No+Image';
        currentProductImageImg.style.display = 'block';
        removeProductImageContainer.style.display = 'none';
    }
    
    const editProductImageInput = document.getElementById('editProductImage');
    editProductImageInput.value = '';
    removeProductImageCheckbox.checked = false;

    editProductModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    
    initializeImagePreviewHandlers();
}

async function deleteProduct(id) {
    try {
        await apiRequest(`/products/${id}`, 'DELETE', null, true);
        showMessageModal('Success', 'Product deleted successfully!', false);
        const productFilterCategorySelect = document.getElementById('productFilterCategory');
        const productSearchInput = document.getElementById('productSearchInput');
        await fetchProductsForDisplay(productFilterCategorySelect.value, productSearchInput.value.trim());
        updateDashboardOverview();
    } catch (error) {
        showMessageModal('Error', `Error deleting product: ${error.message}`, true);
    }
}

async function updateDashboardOverview() {
    try {
        const userData = window.getStoredUserData ? window.getStoredUserData() : null;
        
        const totalProductsCount = document.getElementById('totalProductsCount');
        const totalCategoriesCount = document.getElementById('totalCategoriesCount');
        const categoryProductCountsList = document.getElementById('categoryProductCountsList');

        const productsResponse = await apiRequest('/products/my-store?limit=1000', 'GET', null, true);
        const categoriesResponse = await apiRequest('/categories/my-store', 'GET', null, true);
        
        let products = [];
        if (productsResponse && productsResponse.products) {
            products = productsResponse.products;
        } else if (Array.isArray(productsResponse)) {
            products = productsResponse;
        } else if (productsResponse && Array.isArray(productsResponse.data)) {
            products = productsResponse.data;
        } else {
            products = [];
        }

        let categories = [];
        if (Array.isArray(categoriesResponse)) {
            categories = categoriesResponse;
        } else if (categoriesResponse && Array.isArray(categoriesResponse.categories)) {
            categories = categoriesResponse.categories;
        } else if (categoriesResponse && categoriesResponse.data) {
            categories = categoriesResponse.data;
        } else {
            categories = categoriesResponse || [];
        }

        if (totalProductsCount) {
            totalProductsCount.textContent = products.length;
        }
        
        if (totalCategoriesCount) {
            totalCategoriesCount.textContent = categories.length;
        }

        const categoryCounts = {};
        categories.forEach(cat => {
            if (cat && cat._id && cat.name) {
                categoryCounts[cat._id] = { name: cat.name, count: 0 };
            }
        });

        products.forEach(product => {
            if (product.category) {
                const categoryId = product.category._id || product.category;
                if (categoryCounts[categoryId]) {
                    categoryCounts[categoryId].count++;
                }
            }
        });

        const categoryCountBadge = document.getElementById('categoryCountBadge');
        if (categoryCountBadge) {
            categoryCountBadge.textContent = `${categories.length} Categories`;
        }

        if (categoryProductCountsList) {
            categoryProductCountsList.innerHTML = '';
            if (categories.length === 0) {
                categoryProductCountsList.innerHTML = '<li class="text-gray-200">No categories added yet.</li>';
            } else {
                categories.sort((a, b) => a.name.localeCompare(b.name)).forEach(cat => {
                    if (cat && cat._id && cat.name) {
                        const count = categoryCounts[cat._id] ? categoryCounts[cat._id].count : 0;
                        const li = document.createElement('li');
                        li.classList.add('flex', 'justify-between', 'items-center');
                        li.innerHTML = `
                            <span class="truncate pr-2">${cat.name}</span>
                            <span class="font-bold bg-white/20 text-white text-xs px-2.5 py-0.5 rounded-full shrink-0">${count}</span>
                        `;
                        categoryProductCountsList.appendChild(li);
                    }
                });
            }
        }

    } catch (error) {
        const totalProductsCount = document.getElementById('totalProductsCount');
        const totalCategoriesCount = document.getElementById('totalCategoriesCount');
        const categoryProductCountsList = document.getElementById('categoryProductCountsList');

        if (totalProductsCount) totalProductsCount.textContent = 'N/A';
        if (totalCategoriesCount) totalCategoriesCount.textContent = 'N/A';
        if (categoryProductCountsList) {
            categoryProductCountsList.innerHTML = '<li class="text-red-200">Failed to load counts.</li>';
        }
    }
}

function safeBulkUpdate(productsToUpdate, allProducts) {
    if (!productsToUpdate.length || !allProducts.length) return true;
    
    const updatePercent = productsToUpdate.length / allProducts.length;
    
    if (updatePercent > MAX_PRODUCTS_UPDATE_PERCENT) {
        alert(`❌ SAFETY: You're updating ${Math.round(updatePercent * 100)}% of products. Maximum allowed is 30%. Please edit products individually.`);
        return false;
    }
    
    return true;
}

function getProxiedImageUrl(url) {
    if (!url) return '';
    if (url.startsWith('https://corsproxy.io/?')) {
        return url;
    }
    const isCloudinary = url.includes('res.cloudinary.com');
    const isPlaceholder = url.includes('placehold.co');
    const isSameOrigin = url.startsWith(window.location.origin);

    if (!isCloudinary && !isPlaceholder && !isSameOrigin) {
        return `https://corsproxy.io/?${encodeURIComponent(url)}`;
    }
    return url;
}

function openProductImagePopup(imageUrl, title, description, price) {
    const productImagePopupModal = document.getElementById('productImagePopupModal');
    const popupProductImage = document.getElementById('popupProductImage');
    const popupProductTitle = document.getElementById('popupProductTitle');
    const popupProductDescriptionDetail = document.getElementById('popupProductDescriptionDetail');
    const popupProductPriceDetail = document.getElementById('popupProductPriceDetail');

    const displayImageUrl = getProxiedImageUrl(imageUrl);
    popupProductImage.src = displayImageUrl;
    popupProductTitle.textContent = title;
    popupProductDescriptionDetail.textContent = description || '';

    if (price !== undefined && price !== null && price !== '') {
        popupProductPriceDetail.textContent = `Price: ${price}`;
        popupProductPriceDetail.classList.remove('hidden');
    } else {
        popupProductPriceDetail.textContent = '';
        popupProductPriceDetail.classList.add('hidden');
    }

    productImagePopupModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function closeProductImagePopup() {
    const productImagePopupModal = document.getElementById('productImagePopupModal');
    const popupProductImage = document.getElementById('popupProductImage');
    const popupProductTitle = document.getElementById('popupProductTitle');
    const popupProductDescriptionDetail = document.getElementById('popupProductDescriptionDetail');
    const popupProductPriceDetail = document.getElementById('popupProductPriceDetail');

    productImagePopupModal.classList.add('hidden');
    popupProductImage.src = '';
    popupProductTitle.textContent = '';
    popupProductDescriptionDetail.textContent = '';
    popupProductPriceDetail.textContent = '';
    popupProductPriceDetail.classList.add('hidden');
    document.body.style.overflow = '';
}

function showMessageModal(title, message, isError = false, okButtonText = 'OK') {
    const customMessageModal = document.getElementById('customMessageModal');
    const customMessageTitle = document.getElementById('customMessageTitle');
    const customMessageBody = document.getElementById('customMessageBody');
    const customMessageButtons = document.getElementById('customMessageButtons');

    customMessageTitle.textContent = title;
    customMessageBody.textContent = message;
    customMessageButtons.innerHTML = '';

    const okBtn = document.createElement('button');
    okBtn.textContent = okButtonText;
    okBtn.classList.add('modal-button', 'ok-btn');
    okBtn.addEventListener('click', () => {
        customMessageModal.classList.add('hidden');
        document.body.style.overflow = '';
    });
    customMessageButtons.appendChild(okBtn);

    customMessageModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function showConfirmationModal(title, message, onConfirm, onCancel = () => {}, confirmButtonText = 'Yes', cancelButtonText = 'No') {
    const customMessageModal = document.getElementById('customMessageModal');
    const customMessageTitle = document.getElementById('customMessageTitle');
    const customMessageBody = document.getElementById('customMessageBody');
    const customMessageButtons = document.getElementById('customMessageButtons');

    customMessageTitle.textContent = title;
    customMessageBody.textContent = message;
    customMessageButtons.innerHTML = '';

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = cancelButtonText;
    cancelBtn.classList.add('modal-button', 'cancel-btn');
    cancelBtn.addEventListener('click', () => {
        customMessageModal.classList.add('hidden');
        document.body.style.overflow = '';
        onCancel();
    });
    customMessageButtons.appendChild(cancelBtn);

    const confirmBtn = document.createElement('button');
    confirmBtn.textContent = confirmButtonText;
    confirmBtn.classList.add('modal-button', 'confirm-btn');
    confirmBtn.addEventListener('click', () => {
        customMessageModal.classList.add('hidden');
        document.body.style.overflow = '';
        onConfirm();
    });
    customMessageButtons.appendChild(confirmBtn);

    customMessageModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function clearMessage(element) {
    if (element) {
        element.textContent = '';
        element.classList.add('hidden');
    }
}

function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `fixed top-4 right-4 z-50 p-4 rounded-lg shadow-lg text-white max-w-sm transform transition-transform duration-300 translate-x-full`;
    
    if (type === 'success') {
        notification.classList.add('bg-green-500');
    } else if (type === 'error') {
        notification.classList.add('bg-red-500');
    } else {
        notification.classList.add('bg-blue-500');
    }
    
    notification.innerHTML = `
        <div class="flex items-center">
            <i class="fas fa-${type === 'success' ? 'check' : type === 'error' ? 'exclamation-triangle' : 'info'}-circle mr-2"></i>
            <span>${message}</span>
        </div>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.classList.remove('translate-x-full');
    }, 100);
    
    setTimeout(() => {
        notification.classList.add('translate-x-full');
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 5000);
}

function initializeEventListeners() {
    const removeWallpaperBtn = document.getElementById('removeWallpaperBtn');
    if (removeWallpaperBtn) {
        removeWallpaperBtn.addEventListener('click', removeCurrentWallpaper);
    }

    const allSections = document.querySelectorAll('main section[id$="-section"]');

    function hideAllSections() {
        allSections.forEach(section => {
            section.classList.add('hidden');
        });
    }

    function showSection(sectionId) {
        hideAllSections();
        const targetSection = document.getElementById(sectionId);
        if (targetSection) {
            targetSection.classList.remove('hidden');
            const mainArea = document.querySelector('.main-area');
            if (mainArea) {
                mainArea.scrollTop = 0;
            } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        }
    }

    document.querySelectorAll('.sidebar-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetSectionId = e.currentTarget.dataset.target;
            
            showSection(targetSectionId);

            document.querySelectorAll('.sidebar-link').forEach(innerLink => {
                innerLink.classList.remove('bg-gray-700', 'text-blue-300', 'active:bg-gray-700');
                innerLink.classList.add('hover:bg-gray-700', 'hover:text-blue-300');
            });
            e.currentTarget.classList.add('bg-gray-700', 'text-blue-300');
            e.currentTarget.classList.remove('hover:bg-gray-700', 'hover:text-blue-300');
        });
    });

    const storeForm = document.getElementById('storeForm');
    if (storeForm) {
        storeForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const storeNameInput = document.getElementById('storeName');
            const storeAddressInput = document.getElementById('storeAddress');
            const storePhoneInput = document.getElementById('storePhone');
            const storeDescriptionInput = document.getElementById('storeDescription');
            const storeFacebookInput = document.getElementById('storeFacebook');
            const storeTikTokInput = document.getElementById('storeTikTok');
            const storeWebsiteInput = document.getElementById('storeWebsite');
            const storeLogoInput = document.getElementById('storeLogo');
            const removeStoreLogoCheckbox = document.getElementById('removeStoreLogo');
            const storeBannerInput = document.getElementById('storeBanner');
            const removeStoreBannerCheckbox = document.getElementById('removeStoreBanner');

            const phone = storePhoneInput.value.trim();
            
            if (phone && phone.length > 50) {
                showMessageModal('Validation Error', 'Phone number cannot exceed 50 characters.', true);
                return;
            }

            if (phone && !/^[\+]?[0-9\s\-\(\)\.\/]{6,}$/.test(phone)) {
                showMessageModal('Validation Error', 'Please enter a valid phone number (minimum 6 digits). You can use formats like: +85512345678, 012345678, 097 67 67 854, or 123-456-7890', true);
                return;
            }

            const formData = new FormData();
            formData.append('name', storeNameInput.value);
            formData.append('address', storeAddressInput.value);
            formData.append('phone', phone);
            formData.append('description', storeDescriptionInput.value);
            formData.append('facebookUrl', storeFacebookInput.value);
            formData.append('tiktokUrl', storeTikTokInput.value);
            formData.append('websiteUrl', storeWebsiteInput.value);
            
            const telegramLinks = getTelegramLinksData();
            formData.append('telegramLinks', JSON.stringify(telegramLinks));

            if (storeLogoInput.files[0]) {
                formData.append('logo', storeLogoInput.files[0]);
            } else if (removeStoreLogoCheckbox.checked) {
                formData.append('removeLogo', 'true');
            }

            // Append kept existing banners list (so existing banners aren't deleted when adding new ones)
            formData.append('keptBanners', JSON.stringify(keptExistingBanners));

            // Append newly selected banner files
            if (currentSelectedFiles.length > 0) {
                for (let i = 0; i < currentSelectedFiles.length; i++) {
                    formData.append('banner', currentSelectedFiles[i]);
                }
            } else if (storeBannerInput.files.length > 0) {
                for (let i = 0; i < storeBannerInput.files.length; i++) {
                    formData.append('banner', storeBannerInput.files[i]);
                }
            }

            if (removeStoreBannerCheckbox.checked && keptExistingBanners.length === 0 && currentSelectedFiles.length === 0) {
                formData.append('removeBanner', 'true');
            }

            try {
                const updatedStore = await apiRequest('/stores/my-store', 'PUT', formData, true, true);
                showMessageModal('Success', 'Store details updated successfully!', false);
                
                await fetchStoreDetails();
                
                currentStore = updatedStore;
                updateCurrentBannersDisplay(updatedStore.banner || []);
                updateStoreLogosAndBrand(updatedStore);
                
            } catch (error) {
                showMessageModal('Error', `Error updating store: ${error.message}`, true);
            }
        });
    }

    const copyMenuLinkBtn = document.getElementById('copyMenuLinkBtn');
    if (copyMenuLinkBtn) {
        copyMenuLinkBtn.addEventListener('click', async () => {
            const publicMenuLinkInput = document.getElementById('publicMenuLink');
            try {
                publicMenuLinkInput.select();
                document.execCommand('copy');
                const tempMessageSpan = document.getElementById('copyMessage');
                if (tempMessageSpan) {
                    tempMessageSpan.textContent = 'Link copied to clipboard!';
                    tempMessageSpan.classList.remove('hidden');
                    tempMessageSpan.classList.add('text-green-600');
                    setTimeout(() => {
                        tempMessageSpan.textContent = '';
                        tempMessageSpan.classList.add('hidden');
                        tempMessageSpan.classList.remove('text-green-600', 'text-red-600');
                    }, 3000);
                }
            }
            catch (err) {
                const tempMessageSpan = document.getElementById('copyMessage');
                if (tempMessageSpan) {
                    tempMessageSpan.textContent = 'Failed to copy link. Please copy manually.';
                    tempMessageSpan.classList.remove('hidden');
                    tempMessageSpan.classList.add('text-red-600');
                    setTimeout(() => {
                        tempMessageSpan.textContent = '';
                        tempMessageSpan.classList.add('hidden');
                        tempMessageSpan.classList.remove('text-green-600', 'text-red-600');
                    }, 3000);
                }
            }
        });
    }

    const categoryForm = document.getElementById('categoryForm');
    if (categoryForm) {
        categoryForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const categoryNameInput = document.getElementById('categoryName');
            const name = categoryNameInput.value.trim();
            if (!name) {
                showMessageModal('Input Error', 'Category name cannot be empty.', true);
                return;
            }

            try {
                await apiRequest('/categories', 'POST', { name }, true);
                showMessageModal('Success', 'Category added successfully!', false);
                categoryNameInput.value = '';
                const categorySearchInput = document.getElementById('categorySearchInput');
                if (categorySearchInput) categorySearchInput.value = '';
                categorySearchTerm = '';
                currentCategoryPage = 1;
                await fetchCategories();
                await fetchProductsForDisplay();
                updateDashboardOverview();
            } catch (error) {
                showMessageModal('Error', `Error adding category: ${error.message}`, true);
            }
        });
    }

    const cancelEditCategoryBtn = document.getElementById('cancelEditCategoryBtn');
    if (cancelEditCategoryBtn) {
        cancelEditCategoryBtn.addEventListener('click', () => {
            const editCategoryModal = document.getElementById('editCategoryModal');
            editCategoryModal.classList.add('hidden');
        });
    }

    const editCategoryForm = document.getElementById('editCategoryForm');
    if (editCategoryForm) {
        editCategoryForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const editCategoryIdInput = document.getElementById('editCategoryId');
            const editCategoryNameInput = document.getElementById('editCategoryName');
            const id = editCategoryIdInput.value;
            const name = editCategoryNameInput.value.trim();
            if (!name) {
                showMessageModal('Input Error', 'Category name cannot be empty.', true);
                return;
            }

            try {
                await apiRequest(`/categories/${id}`, 'PUT', { name }, true);
                showMessageModal('Success', 'Category updated successfully!', false);
                const editCategoryModal = document.getElementById('editCategoryModal');
                editCategoryModal.classList.add('hidden');
                await fetchCategories();
                await fetchProductsForDisplay();
                updateDashboardOverview();
            } catch (error) {
                showMessageModal('Error', `Error updating category: ${error.message}`, true);
            }
        });
    }

    const productForm = document.getElementById('productForm');
    if (productForm) {
        const newProductForm = productForm.cloneNode(true);
        productForm.parentNode.replaceChild(newProductForm, productForm);
        
        const freshProductForm = document.getElementById('productForm');
        
        freshProductForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            if (freshProductForm.dataset.submitting === 'true') {
                return;
            }
            
            freshProductForm.dataset.submitting = 'true';
            
            const submitButton = freshProductForm.querySelector('button[type="submit"]');
            const originalButtonText = submitButton.innerHTML;
            submitButton.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Adding Product...';
            submitButton.disabled = true;

            const productNameInput = document.getElementById('productName');
            const productCategorySelect = document.getElementById('productCategory');
            const productDescriptionInput = document.getElementById('productDescription');
            const productPriceInput = document.getElementById('productPrice');
            const productImageUrlInput = document.getElementById('productImageUrl');
            const productImageInput = document.getElementById('productImage');
            const newProductImagePreview = document.getElementById('newProductImagePreview');

            if (!productNameInput.value.trim()) {
                showMessageModal('Input Error', 'Product name is required.', true);
                resetFormState();
                return;
            }

            if (!productCategorySelect.value) {
                showMessageModal('Input Error', 'Please select a category.', true);
                resetFormState();
                return;
            }

            try {
                const formData = new FormData();
                formData.append('title', productNameInput.value);
                formData.append('category', productCategorySelect.value);
                formData.append('description', productDescriptionInput.value);
                formData.append('price', productPriceInput.value);
                formData.append('imageUrl', productImageUrlInput.value);

                if (productImageInput.files[0]) {
                    formData.append('image', productImageInput.files[0]);
                }

                await apiRequest('/products', 'POST', formData, true, true);

                showMessageModal('Success', 'Product added successfully!', false);
                freshProductForm.reset();
                productImageInput.value = '';
                productImageUrlInput.value = '';
                newProductImagePreview.src = '';
                newProductImagePreview.classList.add('hidden');
                const productFilterCategorySelect = document.getElementById('productFilterCategory');
                const productSearchInput = document.getElementById('productSearchInput');
                await fetchProductsForDisplay(productFilterCategorySelect.value, productSearchInput.value.trim());
                updateDashboardOverview();

            } catch (error) {
                showMessageModal('Error', `Error adding product: ${error.message}`, true);
            } finally {
                resetFormState();
            }

            function resetFormState() {
                freshProductForm.dataset.submitting = 'false';
                
                submitButton.innerHTML = originalButtonText;
                submitButton.disabled = false;
            }
        });
    }

    const productImageInput = document.getElementById('productImage');
    if (productImageInput) {
        const newProductImageInput = productImageInput.cloneNode(true);
        productImageInput.parentNode.replaceChild(newProductImageInput, productImageInput);
        
        const freshProductImageInput = document.getElementById('productImage');
        
        freshProductImageInput.addEventListener('change', (event) => {
            const file = event.target.files[0];
            const newProductImagePreview = document.getElementById('newProductImagePreview');
            const productImageUrlInput = document.getElementById('productImageUrl');
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    newProductImagePreview.src = e.target.result;
                    newProductImagePreview.classList.remove('hidden');
                };
                reader.readAsDataURL(file);
                productImageUrlInput.value = '';
                newProductImagePreview.onerror = null;
            } else {
                newProductImagePreview.src = '';
                newProductImagePreview.classList.add('hidden');
            }
        });
    }

    const productImageUrlInput = document.getElementById('productImageUrl');
    if (productImageUrlInput) {
        const newProductImageUrlInput = productImageUrlInput.cloneNode(true);
        productImageUrlInput.parentNode.replaceChild(newProductImageUrlInput, productImageUrlInput);
        
        const freshProductImageUrlInput = document.getElementById('productImageUrl');
        
        freshProductImageUrlInput.addEventListener('input', () => {
            const url = freshProductImageUrlInput.value.trim();
            const newProductImagePreview = document.getElementById('newProductImagePreview');
            const productImageInput = document.getElementById('productImage');
            if (url) {
                const proxiedUrl = getProxiedImageUrl(url);
                newProductImagePreview.src = proxiedUrl;
                newProductImagePreview.classList.remove('hidden');
                productImageInput.value = '';
                newProductImagePreview.onerror = () => {
                    newProductImagePreview.src = 'https://placehold.co/150x150/e2e8f0/64748b?text=Image+Load+Error';
                };
            } else {
                newProductImagePreview.src = '';
                newProductImagePreview.classList.add('hidden');
                newProductImagePreview.onerror = null;
            }
        });
    }

    const cancelEditProductBtn = document.getElementById('cancelEditProductBtn');
    if (cancelEditProductBtn) {
        cancelEditProductBtn.addEventListener('click', () => {
            const editProductModal = document.getElementById('editProductModal');
            editProductModal.classList.add('hidden');
            document.body.style.overflow = '';
        });
    }

    const editProductForm = document.getElementById('editProductForm');
    if (editProductForm) {
        editProductForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const editProductIdInput = document.getElementById('editProductId');
            const editProductNameInput = document.getElementById('editProductName');
            const editProductCategorySelect = document.getElementById('editProductCategory');
            const editProductDescriptionInput = document.getElementById('editProductDescription');
            const editProductPriceInput = document.getElementById('editProductPrice');
            const editProductAvailabilityCheckbox = document.getElementById('editProductAvailabilityCheckbox');
            const editProductImageUrlInput = document.getElementById('editProductImageUrl');
            const editProductImageInput = document.getElementById('editProductImage');
            const removeProductImageCheckbox = document.getElementById('removeProductImage');

            const formData = new FormData();
            formData.append('title', editProductNameInput.value);
            formData.append('category', editProductCategorySelect.value);
            formData.append('description', editProductDescriptionInput.value);
            formData.append('price', editProductPriceInput.value);
            formData.append('isAvailable', editProductAvailabilityCheckbox.checked);

            let imageChanged = false;

            if (editProductImageUrlInput.value.trim() !== '') {
                formData.append('imageUrl', editProductImageUrlInput.value.trim());
                imageChanged = true;
            } else if (editProductImageInput.files[0]) {
                formData.append('image', editProductImageInput.files[0]);
                imageChanged = true;
            } else if (removeProductImageCheckbox.checked) {
                formData.append('removeImage', 'true');
                imageChanged = true;
            }

            if (!imageChanged) {
            }

            try {
                await apiRequest(`/products/${editProductIdInput.value}`, 'PUT', formData, true, true);
                showMessageModal('Success', 'Product updated successfully!', false);
                const editProductModal = document.getElementById('editProductModal');
                editProductModal.classList.add('hidden');
                document.body.style.overflow = '';
                const productFilterCategorySelect = document.getElementById('productFilterCategory');
                const productSearchInput = document.getElementById('productSearchInput');
                await fetchProductsForDisplay(productFilterCategorySelect.value, productSearchInput.value.trim());
                updateDashboardOverview();
            } catch (error) {
                showMessageModal('Error', `Error updating product: ${error.message}`, true);
            }
        });
    }

    const productFilterCategorySelect = document.getElementById('productFilterCategory');
    if (productFilterCategorySelect) {
        productFilterCategorySelect.addEventListener('change', () => {
            const selectedCategoryId = productFilterCategorySelect.value;
            const productSearchInput = document.getElementById('productSearchInput');
            const currentSearchTerm = productSearchInput.value.trim();
            productFilterCategorySelect.dataset.currentFilter = selectedCategoryId;
            
            resetToFirstPage();
            fetchProductsForDisplay(selectedCategoryId, currentSearchTerm);
        });
    }

    const productSearchInput = document.getElementById('productSearchInput');
    if (productSearchInput) {
        productSearchInput.addEventListener('input', () => {
            const currentSearchTerm = productSearchInput.value.trim();
            const productFilterCategorySelect = document.getElementById('productFilterCategory');
            const selectedCategoryId = productFilterCategorySelect.value;
            
            resetToFirstPage();
            fetchProductsForDisplay(selectedCategoryId, currentSearchTerm);
        });
    }

    const categorySearchInput = document.getElementById('categorySearchInput');
    if (categorySearchInput) {
        categorySearchInput.addEventListener('input', () => {
            categorySearchTerm = categorySearchInput.value.trim();
            currentCategoryPage = 1;
            renderCategoriesTable();
        });
    }

    const categoryPaginationContainer = document.getElementById('categoryPaginationContainer');
    if (categoryPaginationContainer) {
        categoryPaginationContainer.addEventListener('click', (e) => {
            const pageBtn = e.target.closest('[data-cat-page]');
            if (pageBtn && !pageBtn.disabled) {
                const newPage = parseInt(pageBtn.dataset.catPage);
                if (!isNaN(newPage) && newPage !== currentCategoryPage) {
                    changeCategoryPage(newPage);
                }
            }
        });
    }

    const closeProductImagePopupBtn = document.getElementById('closeProductImagePopupBtn');
    if (closeProductImagePopupBtn) {
        closeProductImagePopupBtn.addEventListener('click', closeProductImagePopup);
    }
    const productImagePopupModal = document.getElementById('productImagePopupModal');
    if (productImagePopupModal) {
        productImagePopupModal.addEventListener('click', (e) => {
            if (e.target === productImagePopupModal) {
                closeProductImagePopup();
            }
        });
    }

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            try {
                await apiRequest('/auth/logout', 'POST', {}, true);
            } catch (error) {
            } finally {
                window.clearStoredAuth();
                window.location.href = '/login';
            }
        });
    }

    const initialLink = document.querySelector('.sidebar-link[data-target="dashboard-overview-section"]');
    if (initialLink) {
        initialLink.classList.add('bg-gray-700', 'text-blue-300');
        initialLink.classList.remove('hover:bg-gray-700', 'hover:text-blue-300');
    }

    showSection('dashboard-overview-section'); 
    initializeBannerPreview();
    initializeImagePreviewHandlers();
}

function initializeImagePreviewHandlers() {
    const removeProductImageCheckbox = document.getElementById('removeProductImage');
    const currentProductImageImg = document.getElementById('currentProductImage');
    
    if (removeProductImageCheckbox && currentProductImageImg) {
        const newCheckbox = removeProductImageCheckbox.cloneNode(true);
        removeProductImageCheckbox.parentNode.replaceChild(newCheckbox, removeProductImageCheckbox);
        
        const freshCheckbox = document.getElementById('removeProductImage');
        
        freshCheckbox.addEventListener('change', function() {
            if (this.checked) {
                currentProductImageImg.style.display = 'none';
                currentProductImageImg.src = '';
                
                const editProductImageInput = document.getElementById('editProductImage');
                const editProductImageUrlInput = document.getElementById('editProductImageUrl');
                
                if (editProductImageInput) editProductImageInput.value = '';
                if (editProductImageUrlInput) editProductImageUrlInput.value = '';
            } else {
                currentProductImageImg.style.display = 'block';
                currentProductImageImg.src = 'https://placehold.co/300x300?text=No+Image';
            }
        });
    }
    
    const editProductImageInput = document.getElementById('editProductImage');
    if (editProductImageInput) {
        const newInput = editProductImageInput.cloneNode(true);
        editProductImageInput.parentNode.replaceChild(newInput, editProductImageInput);
        
        const freshInput = document.getElementById('editProductImage');
        
        freshInput.addEventListener('change', function(event) {
            const file = event.target.files[0];
            const currentProductImageImg = document.getElementById('currentProductImage');
            const removeProductImageCheckbox = document.getElementById('removeProductImage');
            
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    currentProductImageImg.src = e.target.result;
                    currentProductImageImg.style.display = 'block';
                    
                    if (removeProductImageCheckbox) {
                        removeProductImageCheckbox.checked = false;
                    }
                };
                reader.readAsDataURL(file);
            }
        });
    }
    
    const editProductImageUrlInput = document.getElementById('editProductImageUrl');
    if (editProductImageUrlInput) {
        const newUrlInput = editProductImageUrlInput.cloneNode(true);
        editProductImageUrlInput.parentNode.replaceChild(newUrlInput, editProductImageUrlInput);
        
        const freshUrlInput = document.getElementById('editProductImageUrl');
        
        freshUrlInput.addEventListener('input', function() {
            const url = this.value.trim();
            const currentProductImageImg = document.getElementById('currentProductImage');
            const removeProductImageCheckbox = document.getElementById('removeProductImage');
            
            if (url) {
                const proxiedUrl = getProxiedImageUrl(url);
                currentProductImageImg.src = proxiedUrl;
                currentProductImageImg.style.display = 'block';
                
                if (removeProductImageCheckbox) {
                    removeProductImageCheckbox.checked = false;
                }
                
                currentProductImageImg.onerror = () => {
                    currentProductImageImg.src = 'https://placehold.co/300x300/e2e8f0/64748b?text=Image+Load+Error';
                };
            }
        });
    }
}

window.setActiveUserForAdminPage = setActiveUserForAdminPage;
window.initializeAdminDashboard = initializeAdminDashboard;
window.changePage = changePage;
window.resetToFirstPage = resetToFirstPage;
window.previewWallpaperInModal = previewWallpaperInModal;
window.closeWallpaperPreviewModal = closeWallpaperPreviewModal;
window.selectWallpaper = selectWallpaper;
window.removeCurrentWallpaper = removeCurrentWallpaper;
window.loadAvailableWallpapers = loadAvailableWallpapers;
window.initializeMobileMenu = initializeMobileMenu;
window.updateCurrentBannersDisplay = updateCurrentBannersDisplay;
window.changeCategoryPage = changeCategoryPage;
window.renderCategoriesTable = renderCategoriesTable;