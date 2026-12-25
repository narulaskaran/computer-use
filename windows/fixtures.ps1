Add-Type -AssemblyName System.Speech
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    foreach ($line in @('show numbers','What does the button say?')) {
        $name = if ($line -eq 'show numbers') { 'numbers' } else { 'question' }
        $speaker.SetOutputToWaveFile("$pwd\.deps\$name.wav")
        $speaker.Speak($line)
        $speaker.SetOutputToNull()
    }
} finally { $speaker.Dispose() }
