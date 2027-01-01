(function (global) {
  'use strict';

  const CHANNEL_PREFIX = 'pot_of_pairs_room_';

  class RoomSync {
    constructor(onMessage) {
      this.onMessage = onMessage;
      this.channel = null;
      this.roomCode = null;
    }

    connect(codeKey) {
      this.disconnect();
      this.roomCode = codeKey;
      if ('BroadcastChannel' in global) {
        this.channel = new BroadcastChannel(CHANNEL_PREFIX + codeKey);
        this.channel.onmessage = (event) => {
          if (this.onMessage) this.onMessage(event.data);
        };
      }
    }

    send(payload) {
      if (this.channel) {
        this.channel.postMessage(payload);
      }
    }

    disconnect() {
      if (this.channel) {
        this.channel.close();
        this.channel = null;
      }
    }
  }

  global.RoomSync = RoomSync;
})(window);
