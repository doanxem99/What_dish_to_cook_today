//Base address of the Express API. Set VITE_SERVER_URL at build time for a real deployment.
//In a production build the app is served by the same server, so relative paths are correct.
const serverUrl = import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? 'http://localhost:3000/' : '/');

//Widths the thumbnail route can render; a requested width outside this list falls back to 160.
const THUMB_WIDTHS = [160, 320, 480, 640, 960];

//Two device pixels per CSS pixel for each slot: 160->320, 320->640, 480->960.
const NEXT_THUMB_WIDTH = { 160: 320, 320: 640, 480: 960, 640: 960, 960: 960 };

const thumbWidth = function(_width) {
    const width = Number(_width);
    return THUMB_WIDTHS.includes(width) ? width : THUMB_WIDTHS[0];
};

export default {
    serverUrl : serverUrl.endsWith('/') ? serverUrl : serverUrl + '/',
    getFullPath : function(_relativePath){
        //Because when load background-image by url, it need '/' instead of '\\'.
        //Otherwise, the url will error
        return _relativePath? this.serverUrl + _relativePath.replace(/\\/g, '/') : "";
    },
    //Missing photos fall back to the shipped placeholder rather than a broken icon.
    getImage : function(_relativePath, _kind){
        if (_relativePath) {
            return this.getFullPath(_relativePath);
        }
        return this.serverUrl + 'pictures/defaults/' + (_kind === 'ingredient' ? 'ingredient' : 'dish') + '.png';
    },
    //A card asks the cached route for its own width; the stored path is never guessed from a URL.
    getThumb : function(_relativePath, _width){
        if (!_relativePath) {
            return this.getImage('', 'dish');
        }
        const width = thumbWidth(_width);
        const storedPath = _relativePath.replace(/\\/g, '/');
        return this.serverUrl + 'api/image/thumb?path=' + encodeURIComponent(storedPath) + '&w=' + width;
    },
    //The next allowed width is the 2x candidate; 960 has no larger width, so it stays a single candidate.
    getThumbSrcSet : function(_relativePath, _baseWidth){
        if (!_relativePath) {
            return '';
        }
        const width = thumbWidth(_baseWidth);
        const next = NEXT_THUMB_WIDTH[width];
        const base = this.getThumb(_relativePath, width) + ' ' + width + 'w';
        if (next === width) {
            return base;
        }
        return base + ', ' + this.getThumb(_relativePath, next) + ' ' + next + 'w';
    },
}
