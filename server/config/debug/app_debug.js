const fs = require('fs');
const enumAction = require('../enum/enum_action.js');
const rotation = require('./rotation.js');

let filePath = "./data/test.txt";
let limits = rotation.readLimits(process.env);

const DebugType = {
    Comment : 0,
    Warning : 1,
    Exception : 2
};
const init = function()
{
    limits = rotation.readLimits(process.env);
    let folderPath = __dirname + "/data";
    //filePath = folderPath + "/data_" + (new Date().toISOString().replace(/[-:.]/g, "_")) + ".txt";
    filePath = folderPath + "/data_debug.txt";
    if (!fs.existsSync(folderPath)){
        fs.mkdirSync(folderPath);
    }
    fs.writeFile(filePath, new Date().toISOString() + "\n", err => {
        if (err) {
          console.error(err);
        }
        // file written successfully
      });
}
const writeLine = function(_debugType, _data)
{
    let dataPrint = enumAction.getEnumName(DebugType, _debugType) + " : " + _data;

    //Log to console
    console.log(dataPrint);

    //A size check per line is cheap next to the append, and it needs no timer.
    try {
        if (rotation.shouldRotate(fs.statSync(filePath).size, limits.maxBytes)) {
            rotation.rotateFile(filePath, limits.keep);
        }
    } catch (error) {
        //The file may not exist yet; the append below creates it.
    }

    //Write to file
    fs.appendFile(filePath, dataPrint + "\n", err => {
        if (err) {
          console.error(err);
        }
        // file written successfully
      });
}

module.exports = {
    DebugType,
    
    init,
    writeLine,
};
