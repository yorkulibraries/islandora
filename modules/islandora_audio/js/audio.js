/*jslint browser: true*/
/*global Audio, Drupal*/
/**
 * @file
 * Displays Audio viewer.
 */
(function(Drupal, once) {
  Drupal.behaviors.islandora_audio_captions = {
    attach: function(context, settings) {

      once('islandora_audio_captions', 'audio', context).forEach(function(element) {
        function parseTimestamp(timestamp) {
          const [time, ms] = timestamp.split('.');
          const parts = time.split(':').map(Number);
          let seconds = 0;

          if (parts.length === 3) {
            seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
          } else if (parts.length === 2) {
            seconds = parts[0] * 60 + parts[1];
          } else {
            seconds = parts[0];
          }

          return ms ? seconds + parseFloat("0." + ms) : seconds;
        }

        function parseWebVTT(content) {
          // Matches lines like "00:20.740 --> 00:32.400" or "01:02:15.500 --> 01:02:20.000"
          const timeMarkerRegex = /^([\d:.]+)\s*-->\s*([\d:.]+)$/;
          const lines = content.split('\n');
          const cues = [];
          let currentCue = null;

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (trimmedLine === 'WEBVTT') {
              continue;
            }
            if (!trimmedLine) {
              // Empty line indicates the end of a cue
              if (currentCue) {
                cues.push(currentCue);
                currentCue = null;
              }
              continue;
            }

            const match = trimmedLine.match(timeMarkerRegex);
            if (match) {
              // Timing line
              currentCue = {
                start: parseTimestamp(match[1]),
                end: parseTimestamp(match[2]),
                text: ''
              };
            } else if (currentCue) {
              // Text line
              currentCue.text += (currentCue.text ? '\n' : '') + trimmedLine;
            }
          }

          if (currentCue) {
            cues.push(currentCue);
          }

          return cues;
        }



        element.textTracks.addEventListener('change', function(e) {
          // Which track is showing?
          element.setAttribute('data-showing', false);
          for (let i = 0; i < this.length; i++) {
            if (this[i].mode === 'showing') {
              // Build cues for this track, now we know the index.
              // @todo: Make this work with multiple audio elements.
              var src = document.querySelectorAll("track[kind='captions'], track[kind='subtitles']")[i].getAttribute('src');
              bindVttSource(src);
              element.setAttribute('data-showing', true);
            }
          }
        });

        // Invoke change event to get started.
        const changeEvent = new Event('change');
        element.textTracks.dispatchEvent(changeEvent);

        function bindVttSource(vtt_source) {

          fetch(vtt_source).then(response => {
            if (!response.ok) {
              throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response.text();
          }).then(text => {
            const cues = parseWebVTT(text);

            // Create a Custom Event attached to the timeupdate event to pass cues along.
            element.addEventListener('timeupdate', (e) => {
              const captionEvent = new CustomEvent('updateCaptions', {
                detail: cues
              })
              e.target.dispatchEvent(captionEvent);
            });
            element.addEventListener('updateCaptions', (e) => {
              if (!e.detail) {
                return;
              }
              // Check if a track is showing.
              var showing = e.target.getAttribute('data-showing');
              // Update the caption box.
              let captionsBox = e.target.parentElement.previousElementSibling;

              if (showing === 'true') {
                // Grab the caption for the current time.
                const currentTime = e.target.currentTime;
                let cue = e.detail.find(
                  (cue) =>
                  cue !== null &&
                  currentTime >= cue.start &&
                  currentTime <= cue.end
                );
                if (cue?.text) {
                  captionsBox.innerHTML = cue.text.replace(/\n/g, "<br>");
                } else {
                  captionsBox.innerHTML = '';
                }
              } else {
                captionsBox.innerHTML = '';
              }
            });
          });
        }
      })
    }
  }
})(Drupal, once);
