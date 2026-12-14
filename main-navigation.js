/* Shared main navigation: single source of truth for the five primary screens. */
(function () {
    'use strict';
    const TABS = Object.freeze([
        { id: 'library', label: 'Library' },
        { id: 'discover', label: 'Discover' },
        { id: 'vocabulary', label: 'Vocabulary' },
        { id: 'study', label: 'Study' },
        { id: 'problems', label: 'Problems' }
    ]);
    const TAB_ICONS = Object.freeze({
        library: '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
        discover: '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
        vocabulary: '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="13" y2="12"/></svg>',
        study: '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
        problems: '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>'
    });
    const actions = {
        library: () => window.goToFolder?.(null),
        discover: () => window.showDiscover?.(),
        vocabulary: () => window.showGlobalVocabulary?.(),
        study: () => window.showStudyCenter?.(),
        problems: () => window.showGlobalProblems?.()
    };
    let currentActiveTab = 'library';

    function normalizeTabId(tabId) {
        return TABS.some(tab => tab.id === tabId) ? tabId : 'library';
    }

    function preserveStudyBadge(container, targetButton) {
        if (!container || !targetButton) return null;
        const existingBadge = container.querySelector('.study-center-nav-badge');
        if (!existingBadge) return null;
        return existingBadge.cloneNode(true);
    }

    function renderStandardNav(nav, active) {
        const variant = nav.dataset.navVariant || '';
        const isHeader = variant === 'header';
        const isLibrary = active === 'library';
        const previousScroll = nav.scrollLeft;
        const preservedBadge = preserveStudyBadge(nav, nav.querySelector('.study-center-entry-button'));
        nav.replaceChildren(...TABS.map(tab => {
            const selected = tab.id === active;
            const item = document.createElement(isHeader || !selected ? 'button' : 'span');
            if (isHeader || !selected) item.type = 'button';
            item.dataset.mainTabTarget = tab.id;
            const labelEl = document.createElement('span');
            labelEl.textContent = tab.label;
            item.appendChild(labelEl);
            if (isHeader) {
                item.className = 'header-main-tab' + (selected ? ' is-active' : '');
            } else if (isLibrary) {
                item.className = 'library-primary-tab' + (selected ? ' is-active' : '');
            }
            if (selected) item.setAttribute('aria-current', 'page');
            if (tab.id === 'study') {
                if (isHeader) item.id = 'study-center-library-button';
                item.classList.add('study-center-entry-button');
                item.dataset.studyBadgeHost = 'true';
                if (preservedBadge) item.appendChild(preservedBadge);
            }
            return item;
        }));
        nav.scrollLeft = previousScroll;
    }

    function renderFloatingTabbar(nav, active) {
        nav.dataset.activeTab = active;
        const preservedBadge = preserveStudyBadge(nav, nav.querySelector('.study-center-entry-button'));
        nav.replaceChildren(...TABS.map(tab => {
            const selected = tab.id === active;
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'mobile-tabbar-btn' + (selected ? ' is-active' : '');
            item.dataset.mainTabTarget = tab.id;
            if (selected) item.setAttribute('aria-current', 'page');

            const iconWrap = document.createElement('span');
            iconWrap.className = 'mobile-tabbar-icon';
            iconWrap.innerHTML = TAB_ICONS[tab.id] || '';
            if (tab.id === 'study') {
                item.classList.add('study-center-entry-button');
                item.dataset.studyBadgeHost = 'true';
                if (preservedBadge) iconWrap.appendChild(preservedBadge);
            }

            const label = document.createElement('span');
            label.className = 'mobile-tabbar-label';
            label.textContent = tab.label;

            item.append(iconWrap, label);
            return item;
        }));
    }

    function render(nav) {
        if (!nav) return;
        const active = normalizeTabId(nav.dataset.activeTab || currentActiveTab);
        if (nav.hasAttribute('data-main-nav-floating')) {
            renderFloatingTabbar(nav, active);
            return;
        }
        renderStandardNav(nav, active);
    }

    function setActiveTab(tabId) {
        currentActiveTab = normalizeTabId(tabId);
        const headerNav = document.getElementById('header-main-tabs');
        if (headerNav) {
            headerNav.dataset.activeTab = currentActiveTab;
            renderStandardNav(headerNav, currentActiveTab);
        }
        document.querySelectorAll('nav[data-main-nav-floating]').forEach(nav => {
            renderFloatingTabbar(nav, currentActiveTab);
        });
    }

    function mount(root = document) {
        if (root.matches?.('nav[data-main-nav], nav[data-main-nav-floating]')) render(root);
        root.querySelectorAll?.('nav[data-main-nav], nav[data-main-nav-floating]').forEach(render);
    }

    document.addEventListener('click', event => {
        const button = event.target.closest?.('button[data-main-tab-target]');
        if (!button) return;
        const nav = button.closest('nav[data-main-nav], nav[data-main-nav-floating]');
        if (!nav) return;
        const action = actions[button.dataset.mainTabTarget];
        if (action) action();
    });

    const api = Object.freeze({ tabs: TABS, mount, setActiveTab });
    window.SmartReaderMainNavigation = api;
    window.SmartReaderNavigation = api;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mount());
    else mount();
})();
