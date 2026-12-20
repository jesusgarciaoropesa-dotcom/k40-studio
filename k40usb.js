/* k40usb.js — comunicación con la placa K40 (M2/M3 Nano, CH341 1a86:5512) por WebUSB.
   Es una traducción de nano_library.py de K40 Whisperer (© Scorch Works, GPL).
   Funciona en Chrome de Android (con cable OTG) y en Chrome de escritorio con driver WinUSB. */
(function (root) {
  "use strict";
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  class StopError extends Error {}

  class K40USB {
    constructor() {
      this.dev = null;
      this.timeoutMs = 400;       // lectura de estado
      this.nTimeouts = 10;
      this.writeEp = 2;           // 0x02
      this.readEp = 2;            // 0x82
      this.readLength = 168;
      this.OK = 206; this.BUFFER_FULL = 238; this.CRC_ERROR = 207;
      this.TASK_COMPLETE = 236; this.UNKNOWN_2 = 239; this.TASK_COMPLETE_M3 = 204;
      this.hello = [160];
      const f70 = n => new Array(n).fill(70);
      this.unlockP = [166, 0, 73, 83, 50, 80].concat(f70(26), [166, 15]);
      this.homeP   = [166, 0, 73, 80, 80].concat(f70(27), [166, 228]);
      this.lockP   = [166, 0, 73, 83, 49, 80].concat(f70(26), [166, 0]);   // bloquear motores (IS1P)
      this.estopP  = [166, 0, 73].concat(f70(29), [166, 130]);
      this.stopFlag = { v: false };   // lo pone la interfaz al pulsar PARAR
      this.onStatus = () => {};
    }

    static supported() { return !!(navigator.usb && navigator.usb.requestDevice); }

    // Busca una placa ya autorizada; si no hay, pide permiso (requiere un toque del usuario).
    static async pick() {
      const filters = [{ vendorId: 0x1a86, productId: 0x5512 }];
      const known = await navigator.usb.getDevices();
      const dev = known.find(d => d.vendorId === 0x1a86 && d.productId === 0x5512);
      return dev || await navigator.usb.requestDevice({ filters });
    }

    async open(device) {
      this.dev = device;
      if (!device.opened) await device.open();
      if (device.configuration === null) await device.selectConfiguration(1);
      try { await device.claimInterface(0); }
      catch (e) {
        throw new Error("No se pudo reservar el USB (¿hay otra app usando el láser?): " + e.message);
      }
      // mismo comando de inicialización que K40 Whisperer
      await device.controlTransferOut({ requestType: "vendor", recipient: "device", request: 177, value: 0x0102, index: 0 });
    }

    async release() {
      const d = this.dev; this.dev = null;
      if (d) { try { await d.releaseInterface(0); } catch (e) {} try { await d.close(); } catch (e) {} }
    }

    static crc(line) {   // OneWire CRC (igual que nano_library.OneWireCRC)
      let crc = 0;
      for (let i = 0; i < line.length; i++) {
        let inbyte = line[i];
        for (let j = 0; j < 8; j++) {
          const mix = (crc ^ inbyte) & 1;
          crc >>= 1;
          if (mix) crc ^= 0x8c;
          inbyte >>= 1;
        }
      }
      return crc;
    }

    async sendPacket(line) {
      if (line.length === 34) line[33] = K40USB.crc(line.slice(1, 32));
      const r = await this._withTimeout(this.dev.transferOut(this.writeEp, new Uint8Array(line)), 2000);
      if (r.status !== "ok") throw new Error("USB: " + r.status);
    }

    _withTimeout(p, ms) {
      return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
    }

    async sayHello() {
      let cnt = 0, sent = false;
      while (cnt < this.nTimeouts) {
        cnt++;
        try { await this.sendPacket(this.hello); sent = true; break; } catch (e) { await sleep(5); }
      }
      if (!sent) return null;
      let resp = null, readCnt = 0;
      while (resp === null && readCnt < this.nTimeouts) {
        try {
          const r = await this._withTimeout(this.dev.transferIn(this.readEp, this.readLength), this.timeoutMs);
          if (r.status === "ok" && r.data && r.data.byteLength > 1) resp = new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength);
          else readCnt++;
        } catch (e) { readCnt++; }
      }
      if (resp === null) return null;
      const c = resp[1];
      if ([this.OK, this.BUFFER_FULL, this.CRC_ERROR, this.TASK_COMPLETE, this.TASK_COMPLETE_M3, this.UNKNOWN_2].includes(c)) return c;
      return 9999;
    }

    async unlockRail() { await this.sendPacket(this.unlockP.slice()); }
    // Casa: espera a que la placa termine lo que tenga en marcha, manda la orden con la misma
    // comprobación que los trabajos y espera a que llegue a los finales de carrera, para que
    // ninguna otra orden la corte a medio camino.
    async home(maxMs = 15000) {
      // como K40 Whisperer: la orden de casa tal cual, y sin preguntar a la placa mientras va
      await this.waitFree(3000);
      await this.lockRail(); await sleep(250);
      await this.sendPacket(this.homeP.slice());
      await sleep(8000);
    }
    // Pregunta a la placa hasta que dice que ha terminado (o pasa el tiempo máximo).
    async waitFree(maxMs) {
      const t0 = Date.now();
      while (Date.now() - t0 < maxMs) {
        if (this.stopFlag.v) return;
        const r = await this.sayHello();
        if (r === null || r === this.TASK_COMPLETE || r === this.TASK_COMPLETE_M3) return;
        await sleep(80);
      }
    }
    // Variantes para diagnosticar la vuelta a casa
    async homeRaw()    { await this.sendPacket(this.homeP.slice()); }          // exactamente como K40 Whisperer
    async lockRail()   { await this.sendPacket(this.lockP.slice()); }
    async eStop()      { await this.sendPacket(this.estopP.slice()); }
    async pauseToggle() { try { await this.sendData([80, 78], false); } catch (e) {} }

    async stopSending() {
      try { await this.eStop(); } catch (e) {}
      throw new StopError("Action Stopped by User.");
    }

    // Divide los datos EGV en paquetes de 30 bytes (igual que nano_library.send_data con passes=1)
    static makePackets(data) {
      const blank = [166, 0].concat(new Array(30).fill(70), [166, 80]);
      const packets = [];
      let packet = blank.slice(), cnt = 2;
      for (let i = 0; i < data.length; i++) {
        if (cnt > 31) {
          packet[33] = K40USB.crc(packet.slice(1, 32));
          packets.push(packet);
          packet = blank.slice(); cnt = 2;
        }
        packet[cnt] = data[i]; cnt++;
      }
      packet[33] = K40USB.crc(packet.slice(1, 32));
      packets.push(packet);
      if (cnt > 31) packets.push(blank.slice());
      return packets;
    }

    async sendPacketChecked(line) {
      let timeouts = 1, crcErrors = 1;
      for (;;) {
        if (this.stopFlag.v) await this.stopSending();
        let resp = await this.sayHello();
        while (resp === this.BUFFER_FULL) {
          await sleep(15);
          resp = await this.sayHello();
          if (this.stopFlag.v) await this.stopSending();
        }
        try {
          await this.sendPacket(line);
        } catch (e) {
          timeouts++;
          this.onStatus(timeouts < this.nTimeouts ? "Tiempo agotado USB #" + timeouts
            : "El láser no responde (" + timeouts + " intentos). Pulsa PARAR para dejar de intentar.");
          await sleep(30);
          continue;
        }
        resp = await this.sayHello();
        if (resp === this.CRC_ERROR) {
          crcErrors++;
          this.onStatus("Error de transmisión (CRC) #" + crcErrors);
          continue;
        }
        break;   // OK, o sin estado: se asume que va bien (igual que K40 Whisperer)
      }
    }

    async waitForLaser() {
      for (;;) {
        const resp = await this.sayHello();
        if (resp === this.TASK_COMPLETE || resp === this.TASK_COMPLETE_M3) return;
        if (resp === null) { this.onStatus("El láser dejó de responder al terminar."); return; }
        if (this.stopFlag.v) await this.stopSending();
        await sleep(60);
      }
    }

    // data: array de bytes EGV. onProgress(0..100)
    async sendData(data, waitForLaser, onProgress) {
      const packets = K40USB.makePackets(data);
      let lastUi = 0;
      for (let n = 0; n < packets.length; n++) {
        await this.sendPacketChecked(packets[n]);
        const now = Date.now();
        if (onProgress && now - lastUi > 300) { lastUi = now; onProgress(100 * (n + 1) / packets.length); }
      }
      if (onProgress) onProgress(100);
      if (waitForLaser) await this.waitForLaser();
    }
  }

  root.K40USB = K40USB;
  root.K40StopError = StopError;
})(typeof window !== "undefined" ? window : globalThis);
