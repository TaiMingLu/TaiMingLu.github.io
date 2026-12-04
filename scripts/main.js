import { initializeThemeController, setupThemeController } from './theme-controller.js';
import { applyColorsBasedOnTheme } from './paper-split-controller.js';


const start = () => {
    initializeThemeController();
    setupThemeController();
    applyColorsBasedOnTheme();
};

// The toggle sits above this script in the page, so there is normally nothing to wait for.
if (document.querySelector('.theme-toggle')) start();
else document.addEventListener('DOMContentLoaded', start);
