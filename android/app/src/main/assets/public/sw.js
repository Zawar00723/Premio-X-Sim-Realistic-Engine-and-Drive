/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-7e5eb42b'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "9bb54532b57292a2c70400dcf9dded40"
  }, {
    "url": "pwa-512x512.png",
    "revision": "0fd6c93245e35507d2c41cfa0dd0815d"
  }, {
    "url": "pwa-192x192.png",
    "revision": "6cc7a9afaff2d032fcfa6e7e0b31aba3"
  }, {
    "url": "index.html",
    "revision": "f621abf4e3a9c6c6deccae053d98e96c"
  }, {
    "url": "icon.svg",
    "revision": "fe1325e9fbe3e6d01cf85d1e98a0f1f4"
  }, {
    "url": "favicon.ico",
    "revision": "ae157e6f95e597c12cd7e3802fcad0d9"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "64495deb4a673b850264b85f986c4a60"
  }, {
    "url": "audio/premio-worklet.js",
    "revision": "235496a61c2c33dffcbfe047a4589924"
  }, {
    "url": "assets/index-CY-qUiwP.js",
    "revision": null
  }, {
    "url": "assets/index-B4687ryq.css",
    "revision": null
  }, {
    "url": "assets/aistudio/toyota-supra-rz-1998_06_d63055a4.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "64495deb4a673b850264b85f986c4a60"
  }, {
    "url": "icon.svg",
    "revision": "fe1325e9fbe3e6d01cf85d1e98a0f1f4"
  }, {
    "url": "pwa-192x192.png",
    "revision": "6cc7a9afaff2d032fcfa6e7e0b31aba3"
  }, {
    "url": "pwa-512x512.png",
    "revision": "0fd6c93245e35507d2c41cfa0dd0815d"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "9bb54532b57292a2c70400dcf9dded40"
  }, {
    "url": "manifest.webmanifest",
    "revision": "a2a10422917d1794ccb2c03e1399b851"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));

}));
