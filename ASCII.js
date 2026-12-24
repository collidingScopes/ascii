/*
To do:
Allow toggle for different monospace fonts (Japanese, bolder font, etc.)
Allow image upload, with function to determine based on the file extension and handle accordingly
When image is uploaded, use a new function that accepts the image and then runs scanLines algo on it -- as pseudo video feed
Investigate frame rate unsynced issue when video recording -- video export can have dropped frames / uneven time / low quality
Allow custom char set during Random Text mode (so that you can try with only a few chars)
Add button that exports the relevant chars / line breaks into a textfield, for a specific frame
*/

var webcamVideo = document.getElementById('webcamVideo');
var userVideo = document.getElementById('userVideo');
var defaultVideo = document.getElementById('defaultVideo');

//Final animation canvas
var canvas = document.getElementById("canvas");
var ctx = canvas.getContext("2d");

//Canvas for raw still images from video
const canvasRaw = document.getElementById('canvas-video')
const ctx2 = canvasRaw.getContext("2d", {
    willReadFrequently: true,
});

//canvas for pixelated grayscale images
const canvasPixel = document.getElementById('canvas-video-pixel')
const ctx3 = canvasPixel.getContext("2d");

var webcamAspectRatio = 1;
var webcamVideoMaxWidth = 1080;
var resizedWebcamWidth = Math.min(webcamVideoMaxWidth,Math.floor(window.innerWidth));
var resizedWebcamHeight = Math.round(resizedWebcamWidth / webcamAspectRatio);

var defaultVideoWidth = 480;
var defaultVideoHeight = 848;
var canvasWidth = defaultVideoWidth;
var canvasHeight = defaultVideoHeight;

var maxCanvasWidth = 1080;

var pixelSize;
var numCols;
var numRows;
var alpha=1;

canvas.width = canvasWidth;
canvas.height = canvasHeight;

var effectWidthInput = document.getElementById("effectWidthInput");
effectWidthInput.style.width = canvasWidth;
var effectWidth = Number(effectWidthInput.value)/100;
effectWidthInput.addEventListener("input",refresh);
effectWidthInput.addEventListener("change",refresh);
var effectWidthLabel = document.getElementById("effectWidthLabel");

var videoPixels = [];
var grayscaleDataArray = [];
var avgColorDataArray = [];

var fontFamily = "Courier New";
var fontSize;
//ctx.font;

 //this defines the character set. ordered by darker to lighter colour
const gradient = "____``..--^^~~<>??123456789%%&&@@";
//const gradient = "_______.:!/r(l1Z4H9W8$@";
//const gradient =  "`.-':_,^=;><+!rc*/z?sLTv)J7(|Fi{C}fI31tlu[neoZ5Yxjya]2ESwqkP6h9d4VpOGbUAKXHm8RD#$Bg0MNWQ%&@"
//const gradient =  "`.-':_,^=;<+!rc*/z?sTv7(|Fi{C}fI31tu[neoZ5xjya]2EwqkP6h94VpOGbUKXHm8R#$Bg0NW%&@"
const preparedGradient = gradient.replaceAll('_', '\u00A0')

var randomColumnArray = [];
var startingRowArray = [];

var animationRequest;
var playAnimationToggle = false;
var counter = 0;
var webcamStream;

var mediaRecorder;
var recordedChunks;
var finishedBlob;
var recordingMessageDiv = document.getElementById("videoRecordingMessageDiv");
var videoRecordingMessageText = document.getElementById("videoRecordingMessageText");
var exportProgressText = document.getElementById("exportProgressText");
var exportProgressBar = document.getElementById("exportProgressBar");
var exportProgressTrack = document.getElementById("exportProgressTrack");
var recordVideoState = false;
var directExportInProgress = false;
var directExportCancelRequested = false;
var pendingRefreshAfterExport = false;
var exportFps = 24;
var mobileRecordingActive = false;
var mobileRecorderStartTime = 0;
var mobileRecorderProgressTimer = null;
var mobileRecorderMimeType = "video/mp4";
var mobileRecorderExtension = "mp4";
var mobileRecorderChunks = [];
var exportCanvas = document.createElement("canvas");
var exportCtx = exportCanvas.getContext("2d");
var videoRecordInterval;
var videoEncoder;
var muxer;
var mobileRecorder;
var videofps = 12;
var frameNumber = 0;

//detect user browser
var ua = navigator.userAgent;
var isSafari = false;
var isFirefox = false;
var isIOS = false;
var isAndroid = false;
if(ua.includes("Safari")){
    isSafari = true;
}
if(ua.includes("Firefox")){
    isFirefox = true;
}
if(ua.includes("iPhone") || ua.includes("iPad") || ua.includes("iPod")){
    isIOS = true;
}
if(ua.includes("Android")){
    isAndroid = true;
}
console.log("isSafari: "+isSafari+", isFirefox: "+isFirefox+", isIOS: "+isIOS+", isAndroid: "+isAndroid);

//CREATE USER GUI MENU
var obj = {
    backgroundColor: "#080c37",
    backgroundGradient: true,
    backgroundSaturation: 60,
    fontColor: "#c7205b",
    fontColor2: "#0032ff",
    fontSizeFactor: 3,
    pixelSizeFactor: 70,
    threshold: 30,
    textInput: "wavesand",
    randomness: 15,
    invert: false,
    animationType: 'Random Text',
    exportQuality: 'Original',
    exportFPS: 24,
};

var videoType = "Default";
var animationType = obj.animationType;

var backgroundColor = obj.backgroundColor;
var backgroundRGB = hexToRgb(backgroundColor)
var backgroundHue = getHueFromHex(backgroundColor);
var backgroundSaturation = obj.backgroundSaturation;

var backgroundGradient = obj.backgroundGradient;
var fontSizeFactor = obj.fontSizeFactor;
var pixelSizeFactor = obj.pixelSizeFactor;
var fontColor = obj.fontColor;
var fontHue = getHueFromHex(fontColor);
var fontColor2 = obj.fontColor2;

var threshold = obj.threshold/100;
var textInput = obj.textInput;
var randomness = obj.randomness/100;
var invertToggle = obj.invert;

var gui = new dat.gui.GUI({ autoPlace:false });
gui.close();
var guiOpenToggle = false;

obj['selectVideo'] = function () {
    if(directExportInProgress) return;
    fileInput.click();
};
gui.add(obj, 'selectVideo').name('Upload Video');

obj['useWebcam'] = function () {
    if(directExportInProgress) return;
    videoType = "Webcam";
    changeVideoType();
};
gui.add(obj, 'useWebcam').name('Use Webcam');

gui.addColor(obj, "backgroundColor").name("Background Color").onFinishChange(refresh);
gui.add(obj,"backgroundGradient").name('Bg Gradient?').onChange(refresh);
gui.add(obj, "backgroundSaturation").min(0).max(100).step(1).name('Bg Saturation').onChange(refresh);
gui.addColor(obj, "fontColor").name("Font Color").onFinishChange(refresh);
gui.addColor(obj, "fontColor2").name("Font Color2").onFinishChange(refresh);

gui.add(obj, "fontSizeFactor").min(0).max(10).step(1).name('Font Size Factor').onChange(refresh);
gui.add(obj, "pixelSizeFactor").min(10).max(200).step(1).name('Resolution').onChange(refresh);
gui.add(obj, "threshold").min(0).max(95).step(1).name('Threshold').onChange(refresh);
gui.add(obj,"invert").name('Invert?').onChange(refresh);
gui.add(obj, "randomness").min(0).max(100).step(1).name('Randomness').onChange(refresh);

gui.add(obj, 'animationType', [ 'Random Text', 'User Text'] ).name('Text Type').onChange(refresh);
gui.add(obj, "textInput").onFinishChange(refresh);

if(window.ASCIIStyles && typeof window.ASCIIStyles.attachControls === "function"){
    try {
        window.ASCIIStyles.attachControls(gui, refresh);
    } catch (err) {
        console.error("Failed to attach optional styles:", err);
    }
}

obj['pausePlay'] = function () {
    togglePausePlay();
};
gui.add(obj, 'pausePlay').name("Pause/Play");

obj['saveImage'] = function () {
    saveImage();
};
gui.add(obj, 'saveImage').name("Image Export");

gui.add(obj, 'exportQuality', ['Original', '480p', '720p', '1080p']).name('Export Quality');
gui.add(obj, 'exportFPS', [12, 24, 30]).name('Export FPS').onChange(function(val){
    exportFps = Number(val) || 24;
});

obj['saveVideo'] = function () {
    toggleVideoRecord();
};
gui.add(obj, 'saveVideo').name("Start/Stop Video Export");

customContainer = document.getElementById( 'gui' );
customContainer.appendChild(gui.domElement);

var guiCloseButton = document.getElementsByClassName("close-button");
console.log(guiCloseButton.length);
guiCloseButton[0].addEventListener("click",updateGUIState);

var useWebcamButton = document.getElementById("useWebcamButton");
useWebcamButton.addEventListener("click",function(){
    if(directExportInProgress) return;
    videoType = "Webcam";
    changeVideoType();
});


//turn video input into downsampled cell grid (GPU-accelerated, ~10x faster than pixel-by-pixel JS loops)
const render = (ctx) => {
    if (canvasWidth && canvasHeight) {
        var gridCols = Math.max(1, Math.ceil(canvasWidth / pixelSize));
        var gridRows = Math.max(1, numRows);

        if (canvasRaw.width !== gridCols || canvasRaw.height !== gridRows) {
            canvasRaw.width = gridCols;
            canvasRaw.height = gridRows;
        }

        ctx2.imageSmoothingEnabled = true;
        ctx2.imageSmoothingQuality = "medium";

        //choose video feed and let the browser natively area-downsample to the exact cell grid
        if(videoType == "Webcam"){
            ctx2.drawImage(webcamVideo, 0, 0, gridCols, gridRows);
        } else if(videoType == "Select Video"){
            ctx2.drawImage(userVideo, 0, 0, gridCols, gridRows);
        }  else if(videoType == "Default"){
            ctx2.drawImage(defaultVideo, 0, 0, gridCols, gridRows);
        }

        var sampleCols = Math.min(numCols, gridCols);
        if (sampleCols <= 0 || gridRows <= 0) {
            grayscaleDataArray = [];
            avgColorDataArray = [];
            return;
        }
        var pixelData = ctx2.getImageData(0, 0, sampleCols, gridRows);
        var pixels = pixelData.data;

        grayscaleDataArray = new Array(gridRows);
        avgColorDataArray = new Array(gridRows);

        for(var cellY = 0; cellY < gridRows; cellY++){
            var grayRow = new Array(numCols);
            var colorRow = new Array(numCols);
            var rowOffset = cellY * sampleCols * 4;

            for(var cellX = 0; cellX < numCols; cellX++){
                var sx = cellX < sampleCols ? cellX : sampleCols - 1;
                var idx = rowOffset + sx * 4;
                var avgR = pixels[idx];
                var avgG = pixels[idx + 1];
                var avgB = pixels[idx + 2];

                grayRow[cellX] = 0.299 * avgR + 0.587 * avgG + 0.114 * avgB;
                colorRow[cellX] = [avgR, avgG, avgB];
            }

            grayscaleDataArray[cellY] = grayRow;
            avgColorDataArray[cellY] = colorRow;
        }

    } else {
        ctx2.fillStyle = "#fff";
        ctx2.fillRect(0, 0, canvasWidth, canvasHeight);
    }
}

const getCharByScale = (scale) => {
    const val = Math.floor(scale / 255 * (gradient.length - 1));
    return preparedGradient[val];
}

//draw the text and background color for each frame onto the final canvas
function renderText(){
    if(window.ASCIIStyles && window.ASCIIStyles.getStyle() !== "Classic"){
        try {
            const handled = window.ASCIIStyles.render({
                ctx,
                canvasWidth,
                canvasHeight,
                effectWidth,
                numCols,
                numRows,
                pixelSize,
                fontSize,
                fontSizeFactor,
                fontFamily,
                grayscaleDataArray,
                avgColorDataArray,
                backgroundColor,
                fontColor,
                fontColor2,
                threshold,
                invertToggle,
                randomness,
                animationType,
                textInput,
                counter,
            });
            if(handled) return;
        } catch (err) {
            console.error("Optional style failed, falling back to Classic:", err);
        }
    }
    
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0,0,canvasWidth*effectWidth,canvasHeight);

    for(var col=0; col<numCols; col++){
        for(var row=0; row<numRows; row++){
            if(!grayscaleDataArray[row] || grayscaleDataArray[row][col] === undefined) continue;
            var adjustedThreshold = threshold + (0.2 * Math.sin(counter/30) * randomness);
            var currentGrayValue = grayscaleDataArray[row][col];
            
            var char;
            var currentFontSize = Math.min(fontSize*3, fontSize * fontSizeFactor/3);
            
            //draw background color of pixels
            if(counter%8==0 && Math.random() < randomness*0.002){
                ctx.fillStyle = tweakHexColor(backgroundColor,100*randomness);
                ctx.fillRect(col*pixelSize,row*pixelSize,pixelSize,pixelSize);
            } else if(backgroundGradient){

                var currentBackgroundColor = "hsl("+backgroundHue+","+backgroundSaturation+"%,"+Math.pow(currentGrayValue/255,2)*100+"%)";
                var currentBackgroundColorInvert = "hsl("+backgroundHue+","+backgroundSaturation+"%,"+(1-Math.pow(currentGrayValue/255,2))*100+"%)";
                
                if(invertToggle == false){
                    if(currentGrayValue/255 > adjustedThreshold){
                        ctx.fillStyle = currentBackgroundColor;
                    } else {
                        ctx.fillStyle = "hsl("+backgroundHue+","+backgroundSaturation+"%,"+adjustedThreshold/4*100+"%)";
                    }
                } else {
                    if(currentGrayValue/255 < (1-adjustedThreshold)){
                        ctx.fillStyle = currentBackgroundColorInvert;
                    } else {
                        ctx.fillStyle = "hsl("+backgroundHue+","+backgroundSaturation+"%,"+adjustedThreshold/4*100+"%)";
                    }
                }

                ctx.fillRect(col*pixelSize,row*pixelSize,pixelSize,pixelSize);

            } else {

            }
            
            //choose text character to draw
            if(randomColumnArray[col]){
                if( (((counter+startingRowArray[col]) % 100)/100*numRows)+startingRowArray[col] > row){
                    char = getCharByScale(currentGrayValue);
                } else {
                    char = "";
                }
            } else if(Math.random()<0.005*randomness){
                char = preparedGradient[Math.floor(Math.random()*preparedGradient.length)]; //draw random char
            } else if(animationType == "Random Text"){
                char = getCharByScale(currentGrayValue);
            } else if(animationType == "User Text"){
                char = textInput[(row*numCols+col)%textInput.length];
                if(invertToggle){
                    currentFontSize = Math.min(fontSize*3, Math.floor( (1-Math.pow(currentGrayValue/255,1)) * fontSizeFactor/3 * fontSize ));
                } else {
                    currentFontSize = Math.min(fontSize*3, Math.floor( (Math.pow(currentGrayValue/255,1)) * fontSizeFactor/3 * fontSize ));
                }
            }

            //draw text onto canvas
            ctx.font = currentFontSize+"px "+fontFamily;

            if(invertToggle == false){
                if(currentGrayValue/255 > adjustedThreshold){
                    
                    ctx.fillStyle = interpolateHex(fontColor,fontColor2,(currentGrayValue/255-adjustedThreshold) / (1-adjustedThreshold))                    
                    ctx.fillText(char, col*pixelSize, row*(pixelSize) + pixelSize);
                    //ctx.strokeStyle = fontColor;
                    //ctx.strokeText(char, col*pixelSize + pixelSize/4, row*(pixelSize) + pixelSize/2);
                }
            } else {
                if(currentGrayValue/255 < (1-adjustedThreshold)){
                    
                    ctx.fillStyle = interpolateHex(fontColor2,fontColor,(currentGrayValue/255) / (1-adjustedThreshold))                                        
                    ctx.fillText(char, col*pixelSize, row*(pixelSize) + pixelSize);
                }
            }

        }
        
    }

}

//animation loop to go frame by frame
function loop(){

    if(counter==0){
        console.log("start animation, first frame");
    }
    if(playAnimationToggle){
        counter++;
        render(ctx);

        if(effectWidth < 1){
            //draw the chosen video onto the final canvas
            if(videoType == "Webcam"){
                ctx.drawImage(webcamVideo, 0, 0, canvasWidth, canvasHeight);
            } else if(videoType == "Select Video"){
                ctx.drawImage(userVideo, 0, 0, canvasWidth, canvasHeight);
            }  else if(videoType == "Default"){
                ctx.drawImage(defaultVideo, 0, 0, canvasWidth, canvasHeight);
            }
        }

        renderText();

        if(recordVideoState == true && videoEncoder && videoEncoder.state === "configured"){
            renderCanvasToVideoFrameAndEncode({
                canvas: exportCanvas,
                videoEncoder,
                frameNumber,
                videofps: activeRecordFps
            })
            frameNumber++;
            if(typeof updateRecordingStatus === "function"){
                updateRecordingStatus();
            }
        }
        
        animationRequest = requestAnimationFrame(loop);
    }
}

//HELPER FUNCTIONS BELOW

function selectVideo(){
    if(directExportInProgress) return;
    fileInput.click();
}

function updateGUIState(){
    if(guiOpenToggle){
        guiOpenToggle = false;
    } else {
        guiOpenToggle = true;
    }
}

function refresh(){
    if(directExportInProgress){
        pendingRefreshAfterExport = true;
        return;
    }
    console.log("refresh");
    console.log("canvas width/height: "+canvasWidth+", "+canvasHeight);

    document.getElementById("canvasDiv").setAttribute("style", "width: "+canvasWidth+"px;");
    //effectWidthInput.style.width = canvasWidth;
    effectWidth = Number(effectWidthInput.value)/100;
    effectWidthLabel.innerHTML = "Effect Width: "+Math.round(effectWidth*100)+"%";

    animationType = obj.animationType;
    fontSizeFactor = obj.fontSizeFactor;
    pixelSizeFactor = obj.pixelSizeFactor;
    pixelSize = Math.ceil(Math.min(canvasWidth,canvasHeight)/pixelSizeFactor);
    numCols = Math.ceil(Math.ceil(canvasWidth / pixelSize) * effectWidth);
    numRows = Math.ceil(canvasHeight / pixelSize);
    fontSize = pixelSize/0.65;
    ctx.font = fontSize+"px "+fontFamily;

    fontColor = obj.fontColor;
    fontColor2 = obj.fontColor2;
    fontHue = getHueFromHex(fontColor);
    
    backgroundColor = obj.backgroundColor;
    backgroundRGB = hexToRgb(backgroundColor)
    backgroundHue = getHueFromHex(backgroundColor);
    backgroundSaturation = obj.backgroundSaturation;;
    
    backgroundGradient = obj.backgroundGradient;
    threshold = obj.threshold/100;
    textInput = obj.textInput;
    counter = 0;
    randomness = obj.randomness/100;
    invertToggle = obj.invert;
    randomColumnArray = [];
    startingRowArray = [];

    for(var i=0; i<numCols; i++){
        if(Math.random() < randomness){
            randomColumnArray[i] = true;
            startingRowArray[i] = Math.floor( Math.random() * numRows );
        } else {
            randomColumnArray[i] = false;
        }
    }

    // Immediately re-render the current frame when paused so changes are instant
    if(!playAnimationToggle && !directExportInProgress){
        renderSingleFrame();
    }
}

function renderSingleFrame(){
    var sourceVideo = null;
    if(videoType == "Webcam"){
        sourceVideo = webcamVideo;
    } else if(videoType == "Select Video"){
        sourceVideo = userVideo;
    } else if(videoType == "Default"){
        sourceVideo = defaultVideo;
    }
    if(!sourceVideo || sourceVideo.readyState < 2 || !canvasWidth || !canvasHeight){
        return;
    }
    render(ctx);
    if(effectWidth < 1){
        ctx.drawImage(sourceVideo, 0, 0, canvasWidth, canvasHeight);
    }
    renderText();
}

function togglePausePlay(){
    if(directExportInProgress) return;
    
    if(playAnimationToggle == false){
        if(videoType == "Webcam"){
            startWebcam();
        } else if(videoType == "Select Video"){
            refresh();
            userVideo.play();
            playAnimationToggle = true;
            animationRequest = requestAnimationFrame(loop);
        } else if(videoType == "Default"){
            startDefaultVideo();
        }
    } else {
        stopVideo();
    }
    
}

function changeVideoType(){
    if(directExportInProgress) return;
    stopVideo();

    if(videoType == "Webcam"){
        startWebcam();

    } else if(videoType == "Select Video"){
        console.log("select video file");
        selectVideo();

    } else if(videoType == "Default"){
        startDefaultVideo();
    }

    refresh();

}

function startDefaultVideo(){
    if(playAnimationToggle==true){
        playAnimationToggle = false;
        cancelAnimationFrame(animationRequest);
        console.log("cancel animation");
    }

    canvasWidth = defaultVideoWidth;
    canvasHeight = defaultVideoHeight;
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;

    defaultVideo.play().catch(function(){});
    playAnimationToggle = true;
    animationRequest = requestAnimationFrame(loop);
}

function startWebcam() {

    if(playAnimationToggle==true){
        playAnimationToggle = false;
        cancelAnimationFrame(animationRequest);
        console.log("cancel animation");
    }

    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
        console.error("Webcam not supported in this browser.");
        return;
    }

    navigator.mediaDevices.getUserMedia({
        audio: false,
        video: true
    })
    .then(stream => {
        window.localStream = stream;
        webcamVideo.srcObject = stream;
        webcamVideo.play().catch(function(){});
        if(isIOS || isAndroid){
            webcamAspectRatio = 3/4;
        } else {
            var tracks = stream.getVideoTracks();
            webcamAspectRatio = tracks.length > 0 ? tracks[0].getSettings().aspectRatio : undefined;
        }

        if(!webcamAspectRatio || !Number.isFinite(webcamAspectRatio) || webcamAspectRatio <= 0){
            webcamAspectRatio = 1.33333;
        }
        console.log("Aspect Ratio: "+webcamAspectRatio);

        resizedWebcamWidth = Math.min(webcamVideoMaxWidth,Math.floor(window.innerWidth));
        resizedWebcamHeight = Math.round(resizedWebcamWidth / webcamAspectRatio);
    
        canvasWidth = resizedWebcamWidth;
        canvasHeight = resizedWebcamHeight;
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;

        refresh();

        playAnimationToggle = true;
        animationRequest = requestAnimationFrame(loop);
    })
    .catch((err) => {
        console.log(err);
    });

}

var localStream;
function stopVideo(){

    if(playAnimationToggle==true){
        playAnimationToggle = false;
        cancelAnimationFrame(animationRequest);
        console.log("cancel animation");
    }

    webcamVideo.pause();
    userVideo.pause();
    defaultVideo.pause();

    if(localStream){
        localStream.getTracks().forEach(function(track){
            track.stop();
        });
        localStream = null;
    }
}

var currentUserVideoUrl = null;
var fileInput = document.getElementById("fileInput");
fileInput.addEventListener('change', (e) => {
    if(directExportInProgress) return;

    const file = e.target.files && e.target.files[0];
    if(!file) return;

    if(playAnimationToggle==true){
        playAnimationToggle = false;
        cancelAnimationFrame(animationRequest);
        console.log("cancel animation");
    }

    videoType = "Select Video";

    if(currentUserVideoUrl){
        URL.revokeObjectURL(currentUserVideoUrl);
    }
    const url = URL.createObjectURL(file);
    currentUserVideoUrl = url;

    const onLoaded = () => {
        if(!userVideo.videoWidth || !userVideo.videoHeight) return;
        userVideo.width = userVideo.videoWidth;
        userVideo.height = userVideo.videoHeight;
        console.log("user video width/height: "+userVideo.width+", "+userVideo.height);

        canvasWidth = Math.min(userVideo.videoWidth, maxCanvasWidth);
        canvasHeight = Math.floor(canvasWidth * (userVideo.videoHeight / userVideo.videoWidth)); 

        canvas.width = canvasWidth;
        canvas.height = canvasHeight;

        refresh();
        userVideo.play().catch(function(){});
        playAnimationToggle = true;
        animationRequest = requestAnimationFrame(loop);
    };

    userVideo.addEventListener('loadedmetadata', onLoaded, { once: true });
    userVideo.src = url;
    userVideo.load();
});

function getAverageColor(chosenPixels) {
    var r = 0;
    var g = 0;
    var b = 0;
    var count = chosenPixels.length / 4;
    for (let i = 0; i < count; i++) {
        r += chosenPixels[i * 4];
        g += chosenPixels[i * 4 + 1];
        b += chosenPixels[i * 4 + 2];
    }
    return [r / count, g / count, b / count];
}

function getHueFromHex(hex) {
    const rgb = hexToRgb(hex);
    const r = rgb.r / 255;
    const g = rgb.g / 255;
    const b = rgb.b / 255;
  
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
  
    let hue = 0;
  
    if (delta === 0) {
      hue = 0;
    } else if (max === r) {
      hue = (g - b) / delta;
    } else if (max === g) {
      hue = 2 + (b - r) / delta;
    } else {
      hue = 4 + (r - g) / delta;
    }
  
    hue *= 60;
    if (hue < 0) {
      hue += 360;
    }
  
    return hue;
}

function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : null;
}

function rgbToHue(r, g, b) {
    const rNorm = r / 255;
    const gNorm = g / 255;
    const bNorm = b / 255;
    const hue = Math.atan2(Math.sqrt(3) * (gNorm - bNorm), 2 * rNorm - gNorm - bNorm);
    return hue * 180 / Math.PI;
}

function rgbToSaturation(r, g, b) {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return (max - min) / max;
}

function rgbToLightness(r, g, b) {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return (max + min) / 2 / 255;
}

function interpolateHex(hex1,hex2,factor){
    var hex1RGB = hexToRgb(hex1);
    var hex2RGB = hexToRgb(hex2);
    if(!hex1RGB || !hex2RGB) return "rgb(255,255,255)";
    var f = Math.max(0, Math.min(1, factor));

    var newR = Math.round(hex1RGB.r + (hex2RGB.r - hex1RGB.r)*f);
    var newG = Math.round(hex1RGB.g + (hex2RGB.g - hex1RGB.g)*f);
    var newB = Math.round(hex1RGB.b + (hex2RGB.b - hex1RGB.b)*f);

    var rgbResult = "rgb("+newR+","+newG+","+newB+")";
    return rgbResult;
}

function tweakHexColor(hexColor, range){
    var rgb = hexToRgb(hexColor);
    if(!rgb) return hexColor;

    var clamp255 = function(v){ return Math.max(0, Math.min(255, Math.floor(v))); };
    var newR = clamp255(rgb.r + range*Math.random() - range/2);
    var newG = clamp255(rgb.g + range*Math.random() - range/2);
    var newB = clamp255(rgb.b + range*Math.random() - range/2);

    return rgbToHex(newR, newG, newB);
}

function rgbToHex(r, g, b) {
    var clamp255 = function(v){ return Math.max(0, Math.min(255, Math.round(v))); };
    return "#" + (
      (clamp255(r).toString(16).padStart(2, "0")) +
      (clamp255(g).toString(16).padStart(2, "0")) +
      (clamp255(b).toString(16).padStart(2, "0"))
    );
}

/*
//shortcut hotkey presses
document.addEventListener('keydown', function(event) {
  
    if(event.shiftKey && event.key == 'p'){
        togglePausePlay();
    } else if (event.key === 'i' && event.shiftKey) {
        saveImage();
    } else if (event.key === 'v' && event.shiftKey) {
        toggleVideoRecord();
    } else if (event.key === 'o' && event.shiftKey) {
        dat.GUI.toggleHide();
    } 
   
});

//shortcut hotkey presses
document.addEventListener('keydown', function(event) {
  
    if(event.key === 'h') {
        toggleGUI();
    } 
   
});
*/

function saveImage(){
    const link = document.createElement('a');
    link.style.display = 'none';
    link.href = canvas.toDataURL('image/png');
    link.download = getExportFilename('png');
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
        if(link.parentNode) link.parentNode.removeChild(link);
    }, 500);
}

function toggleGUI(){
    
    if(guiOpenToggle == false){
        gui.open();
        guiOpenToggle = true;
    } else {
        gui.close();
        guiOpenToggle = false;
    }
    
}

function getExportFilename(extension){
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const timePart = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    return `ASCII_${datePart}_${timePart}.${extension}`;
}

function showExportUI(message, progressPercent, progressLabel, indeterminate = false){
    recordingMessageDiv.classList.remove("hidden");
    if(videoRecordingMessageText && message !== null && message !== undefined){
        videoRecordingMessageText.textContent = message;
    }
    if(exportProgressText){
        exportProgressText.textContent = progressLabel || "";
    }
    if(exportProgressBar){
        if(indeterminate){
            exportProgressBar.classList.add("indeterminate");
            exportProgressBar.style.width = "35%";
        } else {
            exportProgressBar.classList.remove("indeterminate");
            const clamped = Math.max(0, Math.min(100, progressPercent || 0));
            exportProgressBar.style.width = clamped + "%";
        }
    }
}

function hideExportUI(){
    recordingMessageDiv.classList.add("hidden");
    if(exportProgressBar){
        exportProgressBar.classList.remove("indeterminate");
        exportProgressBar.style.width = "0%";
    }
    if(exportProgressText){
        exportProgressText.textContent = "";
    }
}

function formatDuration(seconds){
    if(!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const total = Math.floor(seconds);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${String(secs).padStart(2, "0")}`;
}

function getActiveVideoElement(){
    if(videoType === "Select Video") return userVideo;
    if(videoType === "Default") return defaultVideo;
    return null;
}

function supportsWebCodecsMp4(){
    return (
        typeof VideoEncoder !== "undefined" &&
        typeof VideoFrame !== "undefined" &&
        typeof Mp4Muxer !== "undefined" &&
        typeof Mp4Muxer.Muxer === "function"
    );
}

async function getSupportedVideoEncoderConfig(videoWidth, videoHeight, fps){
    // Very high bitrate scaled by resolution * fps (~0.6 bpp) for razor-sharp ASCII/halftone edges
    const bitrate = Math.min(50_000_000, Math.max(12_000_000, Math.round(videoWidth * videoHeight * fps * 0.6)));
    // Prefer High / Main H.264 profiles for crispest entropy coding & text edges before Baseline
    const avcCodecs = [
        "avc1.640034",
        "avc1.640033",
        "avc1.64002a",
        "avc1.4d002a",
        "avc1.42003e",
        "avc1.42002a",
        "avc1.42001f",
    ];

    const probe = async (config, muxerCodec, mode) => {
        try {
            if(typeof VideoEncoder.isConfigSupported === "function"){
                const support = await VideoEncoder.isConfigSupported(config);
                if(support && support.supported){
                    return { config: support.config || config, muxerCodec, mode };
                }
            } else {
                return { config, muxerCodec, mode };
            }
        } catch (err) {
            // Try next candidate
        }
        return null;
    };

    // 1. Best quality: H.264 fixed-quantizer mode (zero rate-control blurring on text/dots)
    for(const codec of avcCodecs){
        for(const hw of ["no-preference", "prefer-software", "prefer-hardware"]){
            const hit = await probe(
                { codec, width: videoWidth, height: videoHeight, framerate: fps, bitrateMode: "quantizer", latencyMode: "quality", hardwareAcceleration: hw },
                "avc",
                "quantizer"
            );
            if(hit) return hit;
        }
    }

    // 2. Next best: H.264 CBR with quality latencyMode (avoid forcing low-quality HW encoders first)
    for(const codec of avcCodecs){
        const candidates = [
            { codec, width: videoWidth, height: videoHeight, bitrate, framerate: fps, bitrateMode: "constant", latencyMode: "quality", hardwareAcceleration: "no-preference" },
            { codec, width: videoWidth, height: videoHeight, bitrate, framerate: fps, bitrateMode: "constant", latencyMode: "quality", hardwareAcceleration: "prefer-software" },
            { codec, width: videoWidth, height: videoHeight, bitrate, framerate: fps, bitrateMode: "constant", latencyMode: "quality" },
            { codec, width: videoWidth, height: videoHeight, bitrate, framerate: fps, bitrateMode: "constant" },
            { codec, width: videoWidth, height: videoHeight, bitrate, framerate: fps, bitrateMode: "variable", latencyMode: "quality" },
            { codec, width: videoWidth, height: videoHeight, bitrate, framerate: fps, bitrateMode: "variable" },
            { codec, width: videoWidth, height: videoHeight, bitrate, framerate: fps },
        ];
        for(const config of candidates){
            const hit = await probe(config, "avc", config.bitrateMode || "default");
            if(hit) return hit;
        }
    }

    // 3. Fallback WebCodecs codec inside MP4: VP9 (sharper than MediaRecorder)
    const vp9Candidates = [
        { config: { codec: "vp09.00.41.08", width: videoWidth, height: videoHeight, framerate: fps, bitrateMode: "quantizer", latencyMode: "quality" }, mode: "vp9-quantizer" },
        { config: { codec: "vp09.00.41.08", width: videoWidth, height: videoHeight, bitrate, framerate: fps, bitrateMode: "constant", latencyMode: "quality" }, mode: "constant" },
        { config: { codec: "vp09.00.10.08", width: videoWidth, height: videoHeight, bitrate, framerate: fps }, mode: "default" },
    ];
    for(const cand of vp9Candidates){
        const hit = await probe(cand.config, "vp9", cand.mode);
        if(hit) return hit;
    }

    return null;
}

function seekVideoTo(video, targetTime){
    return new Promise((resolve) => {
        const clampedTime = Math.max(0, Math.min(targetTime, Math.max(0, (video.duration || 0) - 0.001)));
        if(Math.abs(video.currentTime - clampedTime) < 0.001 && video.readyState >= 2){
            resolve();
            return;
        }

        let finished = false;
        const done = () => {
            if(finished) return;
            finished = true;
            clearTimeout(timer);
            video.removeEventListener("seeked", done);
            resolve();
        };

        const timer = setTimeout(done, 1500);
        video.addEventListener("seeked", done, { once: true });
        try {
            video.currentTime = clampedTime;
        } catch (err) {
            done();
        }
    });
}

function waitForEncoderDrain(encoder, maxQueueSize = 8){
    if(!encoder || encoder.state !== "configured" || encoder.encodeQueueSize <= maxQueueSize){
        return Promise.resolve();
    }
    return new Promise((resolve) => {
        const check = () => {
            if(!encoder || encoder.state !== "configured" || encoder.encodeQueueSize <= maxQueueSize){
                resolve();
            } else {
                setTimeout(check, 10);
            }
        };
        check();
    });
}

function drawCurrentFrameToCanvas(sourceVideo){
    render(ctx);

    if(effectWidth < 1 && sourceVideo){
        ctx.drawImage(sourceVideo, 0, 0, canvasWidth, canvasHeight);
    }

    renderText();
}

function updateRecordingStatus(){
    const fps = activeRecordFps || videofps || 24;
    const elapsedSec = frameNumber / fps;
    showExportUI(
        'Video recording underway. Press menu button or "v" to stop. The video will be saved to your downloads folder afterwards.',
        0,
        `${frameNumber} frames • ${formatDuration(elapsedSec)}`,
        true
    );
}

function toggleVideoRecord(){
    // Cancel active direct export
    if(directExportInProgress){
        directExportCancelRequested = true;
        showExportUI("Cancelling video export...", 0, "Stopping", true);
        return;
    }

    // Stop active recording (WebCodecs live or MediaRecorder)
    if(recordVideoState || mobileRecordingActive){
        chooseEndRecordingFunction();
        return;
    }

    // Start new export / recording
    chooseRecordingFunction();
}

function chooseRecordingFunction(){
    const activeVideo = getActiveVideoElement();
    const canDirectExport =
        activeVideo &&
        Number.isFinite(activeVideo.duration) &&
        activeVideo.duration > 0 &&
        supportsWebCodecsMp4();

    if(canDirectExport){
        exportVideoDirect(activeVideo);
    } else if(videoType === "Webcam" && supportsWebCodecsMp4() && !isIOS && !isAndroid && !isFirefox){
        recordVideoMuxer();
    } else {
        startMobileRecording();
    }
}

function chooseEndRecordingFunction(){
    if(mobileRecordingActive && mobileRecorder && mobileRecorder.state !== "inactive"){
        mobileRecorder.stop();
    } else if(recordVideoState){
        finalizeVideo();
    }
}

function getExportDimensions(srcWidth, srcHeight, preset){
    const presetMap = {
        "480p": 480,
        "720p": 720,
        "1080p": 1080,
    };
    const targetShort = presetMap[preset];
    if(!targetShort || !srcWidth || !srcHeight){
        return {
            width: Math.max(2, Math.floor(srcWidth / 2) * 2),
            height: Math.max(2, Math.floor(srcHeight / 2) * 2),
            scaled: false,
        };
    }

    let outW, outH;
    if(srcWidth >= srcHeight){
        outH = targetShort;
        outW = Math.round(targetShort * (srcWidth / srcHeight));
    } else {
        outW = targetShort;
        outH = Math.round(targetShort * (srcHeight / srcWidth));
    }

    outW = Math.max(2, Math.floor(outW / 2) * 2);
    outH = Math.max(2, Math.floor(outH / 2) * 2);
    return {
        width: outW,
        height: outH,
        scaled: outW !== srcWidth || outH !== srcHeight,
    };
}

// Direct frame-by-frame offline export using WebCodecs + mp4-muxer (no real-time recording needed)
async function exportVideoDirect(video){
    if(directExportInProgress) return;
    directExportInProgress = true;
    directExportCancelRequested = false;

    const wasPlaying = playAnimationToggle;
    const savedTime = video.currentTime;
    const savedCounter = counter;
    const savedLoop = video.loop;

    playAnimationToggle = false;
    cancelAnimationFrame(animationRequest);
    video.pause();
    video.loop = false;

    const dims = getExportDimensions(canvas.width, canvas.height, obj.exportQuality);
    const videoWidth = dims.width;
    const videoHeight = dims.height;

    // Save original canvas & grid state so we can render NATIVELY at target export resolution (never upscaling blurry bitmaps)
    const savedCanvasWidth = canvasWidth;
    const savedCanvasHeight = canvasHeight;
    const savedCanvasElW = canvas.width;
    const savedCanvasElH = canvas.height;
    const savedPixelSize = pixelSize;
    const savedNumCols = numCols;
    const savedNumRows = numRows;
    const savedFontSize = fontSize;
    const savedCanvasStyle = canvas.style.width;

    // Lock visual display size while rendering at full crisp target resolution
    canvas.style.width = savedCanvasElW + "px";
    canvasWidth = videoWidth;
    canvasHeight = videoHeight;
    canvas.width = videoWidth;
    canvas.height = videoHeight;
    pixelSize = Math.ceil(Math.min(videoWidth, videoHeight) / pixelSizeFactor);
    numCols = Math.ceil(Math.ceil(videoWidth / pixelSize) * effectWidth);
    numRows = Math.ceil(videoHeight / pixelSize);
    fontSize = pixelSize / 0.65;
    ctx.font = fontSize + "px " + fontFamily;

    const duration = video.duration;
    const fps = Number(obj.exportFPS) || exportFps || 24;
    const totalFrames = Math.max(1, Math.ceil(duration * fps));
    const frameDurationUs = Math.round(1e6 / fps);
    pendingRefreshAfterExport = false;
    if(window.ASCIIStyles && typeof window.ASCIIStyles.setLocked === "function"){
        window.ASCIIStyles.setLocked(true);
    }

    showExportUI(
        `Preparing direct MP4 export (${videoWidth}x${videoHeight} @ ${fps}fps)...`,
        0,
        `0% (0 / ${totalFrames})`,
        false
    );

    let localMuxer = null;
    let localEncoder = null;
    let fellBackToRecorder = false;
    let stateRestored = false;

    const restoreCanvasState = () => {
        if(stateRestored) return;
        stateRestored = true;
        canvasWidth = savedCanvasWidth;
        canvasHeight = savedCanvasHeight;
        canvas.width = savedCanvasElW;
        canvas.height = savedCanvasElH;
        canvas.style.width = savedCanvasStyle;
        pixelSize = savedPixelSize;
        numCols = savedNumCols;
        numRows = savedNumRows;
        fontSize = savedFontSize;
        ctx.font = fontSize + "px " + fontFamily;
    };

    try {
        const chosen = await getSupportedVideoEncoderConfig(videoWidth, videoHeight, fps);
        if(!chosen){
            console.warn("[Export] WebCodecs encoder not supported; falling back to MediaRecorder.");
            fellBackToRecorder = true;
            directExportInProgress = false;
            restoreCanvasState();
            video.loop = savedLoop;
            startMobileRecording();
            return;
        }

        const encoderConfig = chosen.config;
        const muxerCodec = chosen.muxerCodec;
        const encodeMode = chosen.mode;
        console.log("[Export] Direct MP4 config:", {
            muxerCodec,
            codec: encoderConfig.codec,
            mode: encodeMode,
            width: videoWidth,
            height: videoHeight,
            fps,
            bitrate: encoderConfig.bitrate || "quantizer",
            hardwareAcceleration: encoderConfig.hardwareAcceleration || "default",
        });

        localMuxer = new Mp4Muxer.Muxer({
            target: new Mp4Muxer.ArrayBufferTarget(),
            video: {
                codec: muxerCodec,
                width: videoWidth,
                height: videoHeight,
            },
            firstTimestampBehavior: "offset",
            fastStart: "in-memory",
        });

        let encoderError = null;
        localEncoder = new VideoEncoder({
            output: (chunk, meta) => localMuxer.addVideoChunk(chunk, meta),
            error: (e) => {
                console.error("VideoEncoder error:", e);
                encoderError = e;
            },
        });

        localEncoder.configure(encoderConfig);

        const startTimeMs = performance.now();
        let lastUiUpdateMs = 0;
        let lastYieldMs = startTimeMs;

        for(let i = 0; i < totalFrames; i++){
            if(directExportCancelRequested){
                break;
            }
            if(encoderError){
                throw encoderError;
            }

            const targetTime = Math.min(i / fps, Math.max(0, duration - 0.001));
            await seekVideoTo(video, targetTime);

            counter = i + 1;
            drawCurrentFrameToCanvas(video);

            // Canvas is already rendered natively at exact target videoWidth x videoHeight
            const frame = new VideoFrame(canvas, {
                timestamp: Math.round((i * 1e6) / fps),
                duration: frameDurationUs,
            });

            // Keyframe every 1s keeps thin ASCII edges crisp throughout the video
            const keyFrame = (i % fps) === 0;
            const encodeOpts = { keyFrame };
            if(encodeMode === "quantizer" && muxerCodec === "avc"){
                encodeOpts.avc = { quantizer: 18 };
            } else if(encodeMode === "vp9-quantizer" && muxerCodec === "vp9"){
                encodeOpts.vp9 = { quantizer: 20 };
            }
            localEncoder.encode(frame, encodeOpts);
            frame.close();

            if(localEncoder.encodeQueueSize > 16){
                await waitForEncoderDrain(localEncoder, 8);
            }

            const nowMs = performance.now();
            const doneCount = i + 1;
            if(doneCount === totalFrames || nowMs - lastUiUpdateMs >= 45){
                lastUiUpdateMs = nowMs;
                const percent = Math.round((doneCount / totalFrames) * 100);
                const elapsedSec = (nowMs - startTimeMs) / 1000;
                const etaSec = doneCount > 1 ? (elapsedSec / doneCount) * (totalFrames - doneCount) : 0;
                const etaText = doneCount < totalFrames && elapsedSec > 0.5 ? ` • ETA ${formatDuration(etaSec)}` : "";

                showExportUI(
                    `Exporting MP4 (${videoWidth}x${videoHeight} @ ${fps}fps)...`,
                    percent,
                    `${percent}% (${doneCount} / ${totalFrames} frames)${etaText}`,
                    false
                );
            }

            // Yield only ~30x/sec instead of sleeping >=4ms on every single frame
            if(nowMs - lastYieldMs >= 32){
                lastYieldMs = nowMs;
                await new Promise((resolve) => setTimeout(resolve, 0));
            }
        }

        if(directExportCancelRequested){
            if(localEncoder && localEncoder.state !== "closed"){
                try { localEncoder.close(); } catch (err) {}
            }
            showExportUI("Video export cancelled.", 0, "Cancelled", false);
            setTimeout(() => {
                if(!directExportInProgress && !recordVideoState && !mobileRecordingActive){
                    hideExportUI();
                }
            }, 1500);
        } else {
            showExportUI("Finalizing MP4 file...", 100, "100% • Finalizing", false);
            await localEncoder.flush();
            localMuxer.finalize();
            localEncoder.close();

            const buffer = localMuxer.target.buffer;
            finishedBlob = new Blob([buffer], { type: "video/mp4" });
            console.log(`[Export] Done: ${(finishedBlob.size / (1024 * 1024)).toFixed(2)} MB (${videoWidth}x${videoHeight} @ ${fps}fps, ${encoderConfig.codec})`);
            downloadBlob(finishedBlob, "mp4");

            showExportUI("Export complete! Saved to your downloads folder.", 100, "100% • Done", false);
            setTimeout(() => {
                if(!directExportInProgress && !recordVideoState && !mobileRecordingActive){
                    hideExportUI();
                }
            }, 2500);
        }
    } catch (err) {
        console.error("Direct export failed:", err);
        if(localEncoder && localEncoder.state !== "closed"){
            try { localEncoder.close(); } catch (e) {}
        }
        showExportUI("Direct export failed. Falling back to recording...", 0, "Retrying", true);
        fellBackToRecorder = true;
        directExportInProgress = false;
        restoreCanvasState();
        video.loop = savedLoop;
        video.currentTime = savedTime;
        counter = savedCounter;
        startMobileRecording();
        return;
    } finally {
        directExportInProgress = false;
        directExportCancelRequested = false;

        // Restore original canvas dimensions & grid state (no-op if already restored before fallback)
        restoreCanvasState();

        if(window.ASCIIStyles && typeof window.ASCIIStyles.setLocked === "function"){
            window.ASCIIStyles.setLocked(false);
        }

        if(pendingRefreshAfterExport){
            pendingRefreshAfterExport = false;
            refresh();
        }

        if(!fellBackToRecorder){
            video.loop = savedLoop;
            video.currentTime = savedTime;
            counter = savedCounter;

            if(wasPlaying){
                video.play().catch(() => {});
                playAnimationToggle = true;
                animationRequest = requestAnimationFrame(loop);
            }
        }
    }
}

var activeRecordFps = 24;
var activeRecordMode = "default";
var activeRecordMuxerCodec = "avc";

// Live WebCodecs canvas recording (used for Webcam stream)
async function recordVideoMuxer() {
    if(directExportInProgress || recordVideoState) return;
    console.log("start muxer video recording");
    var videoWidth = Math.floor(canvas.width / 2) * 2;
    var videoHeight = Math.floor(canvas.height / 2) * 2;
    console.log("Video dimensions: " + videoWidth + ", " + videoHeight);

    exportCanvas.width = videoWidth;
    exportCanvas.height = videoHeight;
    frameNumber = 0;
    activeRecordFps = Number(obj.exportFPS) || videofps || 24;

    const chosen = await getSupportedVideoEncoderConfig(videoWidth, videoHeight, activeRecordFps);
    if(!chosen){
        console.warn("[Export] WebCodecs encoder unavailable; falling back to MediaRecorder.");
        startMobileRecording();
        return;
    }

    const encoderConfig = chosen.config;
    activeRecordMode = chosen.mode;
    activeRecordMuxerCodec = chosen.muxerCodec;

    muxer = new Mp4Muxer.Muxer({
        target: new Mp4Muxer.ArrayBufferTarget(),
        video: {
            codec: activeRecordMuxerCodec,
            width: videoWidth,
            height: videoHeight,
        },
        firstTimestampBehavior: "offset",
        fastStart: "in-memory",
    });

    videoEncoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (e) => console.error("VideoEncoder error:", e),
    });

    videoEncoder.configure(encoderConfig);

    // Only flip recordVideoState AFTER encoder & muxer are fully configured
    recordVideoState = true;
    showExportUI(
        'Video recording underway. Press menu button or "v" to stop. The video will be saved to your downloads folder afterwards.',
        0,
        "0 frames • 0:00",
        true
    );
}

// Finish and export live WebCodecs video
async function finalizeVideo(){
    console.log("finalize muxer video");
    clearInterval(videoRecordInterval);
    recordVideoState = false;

    showExportUI("Finalizing video...", 100, "Finalizing", true);

    try {
        if(videoEncoder && videoEncoder.state !== "closed"){
            await videoEncoder.flush();
            videoEncoder.close();
        }
        if(muxer){
            muxer.finalize();
            let buffer = muxer.target.buffer;
            finishedBlob = new Blob([buffer], { type: "video/mp4" });
            downloadBlob(finishedBlob, "mp4");
        }
    } catch (err) {
        console.error("Failed to finalize video:", err);
    } finally {
        videoEncoder = null;
        muxer = null;
        hideExportUI();
    }
}

async function renderCanvasToVideoFrameAndEncode({
    canvas,
    videoEncoder,
    frameNumber,
    videofps,
}) {
    if(!videoEncoder || videoEncoder.state !== "configured") return;

    exportCtx.drawImage(
        document.getElementById("canvas"),
        0,
        0,
        exportCanvas.width,
        exportCanvas.height
    );

    let frame = new VideoFrame(canvas, {
        timestamp: Math.round((frameNumber * 1e6) / videofps),
        duration: Math.round(1e6 / videofps),
    });

    const keyFrame = (frameNumber % Math.max(1, videofps)) === 0;
    const encodeOpts = { keyFrame };
    if(activeRecordMode === "quantizer" && activeRecordMuxerCodec === "avc"){
        encodeOpts.avc = { quantizer: 18 };
    } else if(activeRecordMode === "vp9-quantizer" && activeRecordMuxerCodec === "vp9"){
        encodeOpts.vp9 = { quantizer: 20 };
    }
    videoEncoder.encode(frame, encodeOpts);
    frame.close();
}

function downloadBlob(blob, extension = "mp4") {
    const targetBlob = blob || finishedBlob;
    if(!targetBlob) return;
    console.log("download video");
    let url = window.URL.createObjectURL(targetBlob);
    let a = document.createElement("a");
    a.style.display = "none";
    a.href = url;
    a.download = getExportFilename(extension);
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
        if(a.parentNode) a.parentNode.removeChild(a);
        window.URL.revokeObjectURL(url);
    }, 1000);
}

function pickMediaRecorderFormat(){
    const options = [
        { mimeType: "video/mp4", extension: "mp4" },
        { mimeType: "video/webm;codecs=vp9", extension: "webm" },
        { mimeType: "video/webm;codecs=vp8", extension: "webm" },
        { mimeType: "video/webm", extension: "webm" },
    ];
    for(const opt of options){
        if(typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function"){
            if(MediaRecorder.isTypeSupported(opt.mimeType)){
                return opt;
            }
        }
    }
    return { mimeType: "", extension: "webm" };
}

// Fallback MediaRecorder recording (for browsers without WebCodecs or mobile devices)
function startMobileRecording(){
    const activeVideo = getActiveVideoElement();
    const format = pickMediaRecorderFormat();
    mobileRecorderMimeType = format.mimeType || "video/webm";
    mobileRecorderExtension = format.extension;
    mobileRecorderChunks = [];

    const recordFps = Number(obj.exportFPS) || videofps || 24;
    var stream = canvas.captureStream(recordFps);
    const targetBitrate = Math.min(20_000_000, Math.max(4_000_000, Math.round(canvas.width * canvas.height * 8)));
    try {
        const recOpts = { videoBitsPerSecond: targetBitrate };
        if(format.mimeType) recOpts.mimeType = format.mimeType;
        mobileRecorder = new MediaRecorder(stream, recOpts);
    } catch (err) {
        try {
            mobileRecorder = format.mimeType
                ? new MediaRecorder(stream, { mimeType: format.mimeType })
                : new MediaRecorder(stream);
        } catch (err2) {
            mobileRecorder = new MediaRecorder(stream);
        }
    }

    mobileRecorder.addEventListener("dataavailable", (e) => {
        if(e.data && e.data.size > 0){
            mobileRecorderChunks.push(e.data);
        }
    });
    mobileRecorder.addEventListener("stop", finalizeMobileVideo);

    const savedLoop = activeVideo ? activeVideo.loop : true;
    const onEnded = () => {
        if(mobileRecordingActive && mobileRecorder && mobileRecorder.state !== "inactive"){
            mobileRecorder.stop();
        }
    };

    if(activeVideo && Number.isFinite(activeVideo.duration) && activeVideo.duration > 0){
        activeVideo.loop = false;
        activeVideo.currentTime = 0;
        activeVideo.addEventListener("ended", onEnded, { once: true });
        activeVideo.play().catch(() => {});
        if(!playAnimationToggle){
            playAnimationToggle = true;
            animationRequest = requestAnimationFrame(loop);
        }
    }

    mobileRecorder._cleanup = () => {
        if(activeVideo){
            activeVideo.removeEventListener("ended", onEnded);
            activeVideo.loop = savedLoop;
        }
    };

    console.log("start MediaRecorder video recording (" + mobileRecorderMimeType + ")");
    console.log("Video dimensions: " + canvas.width + ", " + canvas.height);

    mobileRecordingActive = true;
    mobileRecorderStartTime = performance.now();
    mobileRecorder.start(200);

    clearInterval(mobileRecorderProgressTimer);
    mobileRecorderProgressTimer = setInterval(() => {
        if(!mobileRecordingActive) return;
        if(activeVideo && Number.isFinite(activeVideo.duration) && activeVideo.duration > 0){
            const percent = Math.min(100, Math.round((activeVideo.currentTime / activeVideo.duration) * 100));
            showExportUI(
                'Video recording underway. Press menu button or "v" to stop. The video will be saved to your downloads folder afterwards.',
                percent,
                `${percent}% • ${formatDuration(activeVideo.currentTime)} / ${formatDuration(activeVideo.duration)}`,
                false
            );
        } else {
            const elapsedSec = (performance.now() - mobileRecorderStartTime) / 1000;
            showExportUI(
                'Video recording underway. Press menu button or "v" to stop. The video will be saved to your downloads folder afterwards.',
                0,
                `Recording • ${formatDuration(elapsedSec)}`,
                true
            );
        }
    }, 150);

    showExportUI(
        'Video recording underway. Press menu button or "v" to stop. The video will be saved to your downloads folder afterwards.',
        0,
        activeVideo ? "0%" : "Recording • 0:00",
        !activeVideo
    );
}

function finalizeMobileVideo() {
    console.log("finish MediaRecorder video recording");
    clearInterval(mobileRecorderProgressTimer);
    mobileRecordingActive = false;

    if(mobileRecorder && typeof mobileRecorder._cleanup === "function"){
        mobileRecorder._cleanup();
    }

    if(mobileRecorderChunks.length > 0){
        finishedBlob = new Blob(mobileRecorderChunks, { type: mobileRecorderMimeType });
        downloadBlob(finishedBlob, mobileRecorderExtension);
    }
    mobileRecorderChunks = [];
    hideExportUI();
}

//MAIN METHOD
refresh();
startDefaultVideo();