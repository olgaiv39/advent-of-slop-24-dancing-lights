const {readFile} = require('node:fs/promises');

function silentWav(seconds) {
  const sampleRate = 8000;
  const bytes = seconds * sampleRate * 2;
  const wav = Buffer.alloc(44 + bytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // Mono
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(bytes, 40);
  return wav;
}

async function chooseTrack(page, button, name, seconds) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator(button).click(),
  ]);
  await chooser.setFiles({name: `${name}.wav`, mimeType: 'audio/wav', buffer: silentWav(seconds)});
  await page.waitForFunction(({name, seconds}) => {
    const audio = document.querySelector('#audio');
    return document.querySelector('#track-name').textContent === name &&
      audio.getAttribute('src')?.startsWith('blob:') && Math.abs(audio.duration - seconds) < 0.02;
  }, {name, seconds});
  return page.locator('#audio').getAttribute('src');
}

module.exports = async ({page,assert})=>{
  await page.evaluate(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Test permission denied','NotAllowedError');};
  });
  await page.locator('#open-mic').click();
  await page.getByText('Microphone permission was denied.',{exact:false}).waitFor();
  assert.ok(await page.locator('#opening').isVisible());

  await page.evaluate(()=>{
    // A disconnected MediaStreamDestination supplies tracks without a device.
    const context=new AudioContext();
    const createSource=AudioContext.prototype.createMediaStreamSource;
    const createAnalyser=AudioContext.prototype.createAnalyser;
    const fixture={mode:'success',tracks:[],pending:[],nodes:[],links:[]};
    window.testMicrophone=fixture;
    function observe(node,kind) {
      const record={kind,disconnected:0};
      fixture.nodes.push(record);
      const disconnect=node.disconnect;
      node.disconnect=function(...args) {
        record.disconnected++;
        return disconnect.apply(this,args);
      };
      return node;
    }
    AudioContext.prototype.createMediaStreamSource=function(stream) {
      if(fixture.mode==='source')throw Error('Fixture source creation failed');
      const node=observe(createSource.call(this,stream),'source');
      const connect=node.connect;
      node.connect=function(...args) {
        fixture.links.push(args[0] instanceof AnalyserNode ? 'analyser' : 'other');
        const result=connect.apply(this,args);
        if(fixture.mode==='connect')throw Error('Fixture failed after connecting the audio nodes');
        return result;
      };
      return node;
    };
    AudioContext.prototype.createAnalyser=function() {
      if(fixture.mode==='analyser')throw Error('Fixture analyser creation failed');
      const analyser=observe(createAnalyser.call(this),'analyser');
      if(fixture.mode==='meter')Object.defineProperty(analyser,'frequencyBinCount',{
        get(){throw Error('Fixture meter initialization failed');},
      });
      return analyser;
    };
    navigator.mediaDevices.getUserMedia=async()=>{
      const stream=context.createMediaStreamDestination().stream;
      fixture.tracks.push(stream.getAudioTracks()[0]);
      if(fixture.mode==='pending')return new Promise(resolve=>fixture.pending.push(()=>resolve(stream)));
      return stream;
    };
    fixture.restore=async()=>{
      AudioContext.prototype.createMediaStreamSource=createSource;
      AudioContext.prototype.createAnalyser=createAnalyser;
      await context.close();
    };
  });

  for(const [stage,kinds] of [
    ['source',[]], ['analyser',['source']], ['connect',['source','analyser']], ['meter',['source','analyser']],
  ]){
    await page.evaluate(mode=>{
      window.testMicrophone.mode=mode;
      window.testMicrophone.nodes.length=0;
    },stage);
    await page.locator('#open-mic').click();
    await page.getByText('The microphone could not start.',{exact:false}).waitFor();
    assert.ok(await page.locator('#opening').isVisible());
    assert.ok(await page.locator('#open-mic').isEnabled());
    assert.ok(await page.locator('#stop-mic').isHidden());
    assert.doesNotMatch(await page.locator('#track-name').textContent(),/Microphone live/);
    const {state,nodes}=await page.evaluate(()=>({
      state:window.testMicrophone.tracks.at(-1).readyState,
      nodes:window.testMicrophone.nodes,
    }));
    assert.equal(state,'ended',stage);
    assert.deepEqual(nodes,kinds.map(kind=>({kind,disconnected:1})),stage);
  }

  await page.evaluate(()=>{window.testMicrophone.mode='success';});
  await page.locator('#open-mic').click();
  await page.locator('#stop-mic').waitFor();
  assert.match(await page.locator('#track-name').textContent(),/Microphone live/);
  assert.equal(await page.evaluate(()=>window.testMicrophone.tracks.at(-1).readyState),'live');
  await page.locator('#source').click();
  await page.locator('#opening').waitFor();
  assert.equal(await page.evaluate(()=>window.testMicrophone.tracks.at(-1).readyState),'ended');

  const pendingMic=async()=>{
    await page.evaluate(()=>{window.testMicrophone.mode='pending';});
    await page.locator('#open-mic').click();
    await page.waitForFunction(()=>window.testMicrophone.pending.length===1);
  };
  const finishObsolete=async()=>{
    await page.evaluate(()=>window.testMicrophone.pending.shift()());
    await page.waitForFunction(()=>window.testMicrophone.tracks[0].readyState==='ended');
  };
  await page.evaluate(()=>{window.testMicrophone.tracks.length=0;window.testMicrophone.nodes.length=0;});
  await pendingMic();
  await page.locator('#open-demo').click();
  await finishObsolete();
  assert.match(await page.locator('#track-name').textContent(),/silent/i);
  assert.equal(await page.evaluate(()=>window.testMicrophone.nodes.length),0);
  await page.locator('#source').click();

  await page.evaluate(()=>{window.testMicrophone.tracks.length=0;});
  await pendingMic();
  await page.locator('#open-demo').click();
  await page.locator('#source').click();
  await page.evaluate(()=>{window.testMicrophone.mode='success';});
  await page.locator('#open-mic').click();
  await page.locator('#stop-mic').waitFor();
  await finishObsolete();
  assert.match(await page.locator('#track-name').textContent(),/Microphone live/);
  assert.equal(await page.evaluate(()=>window.testMicrophone.tracks.at(-1).readyState),'live');
  assert.equal(await page.evaluate(()=>window.testMicrophone.nodes.length),2);
  assert.deepEqual(await page.evaluate(()=>[...new Set(window.testMicrophone.links)]),['analyser']);
  await page.locator('#source').click();
  await page.locator('#opening').waitFor();
  await page.evaluate(()=>window.testMicrophone.restore());

  const firstSource = await chooseTrack(page,'#open-file','First track',2);
  const replacementSource = await chooseTrack(page,'#replace','Replacement track',3);
  assert.notEqual(replacementSource,firstSource,'Replacing a track must load a different audio source.');
  await page.locator('#source').click();
  await page.locator('#opening').waitFor();

  await page.locator('#open-demo').click();
  await page.locator('#controls').waitFor();
  assert.match(await page.locator('#track-name').textContent(),/silent/i);
  assert.ok(await page.locator('#audio').evaluate(audio=>audio.paused&&!audio.getAttribute('src')));

  await page.locator('#venue.ready').waitFor();
  await page.locator('#save').click();
  await page.locator('#postcard').check();
  const [postcard] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#download').click(),
  ]);
  assert.equal(postcard.suggestedFilename(),'winter-nocturne-postcard.png');
  const png = await readFile(await postcard.path());
  assert.deepEqual(png.subarray(0,8),Buffer.from('89504e470d0a1a0a','hex'));
  assert.equal(png.toString('ascii',12,16),'IHDR');
  const {width,height} = page.viewportSize();
  const dimensions = width < height ? [1600,2400] : [2400,1350];
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],dimensions);
  await page.locator('#save-dialog').getByRole('button',{name:'Close',exact:true}).click();
};
