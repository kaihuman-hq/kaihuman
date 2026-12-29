// The app entry. Storage first: core stores read it while they are constructed, and expo-router
// imports them through the routes. The OS also starts here for the headless background task.
// The usage log's start mark comes before it: it imports nothing.
import './src/usage/start-mark.js';
import './src/runtime/storage-entry.js';
import 'expo-router/entry';
