import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import Main, { meta } from './pages/Main.js';

hydrateRoot(document.getElementById('root'), React.createElement(Main, meta.defaults));
