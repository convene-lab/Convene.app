package app.convene.pulls;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Mirrors lib/data/clientLog.ts: keep the two in step. */
final class UrlScanner {
    private static final int MAX_LINE = 64 * 1024;
    private static final Pattern URL = Pattern.compile(
            "https?://[^\\s\"'<>]*aki-gm-resources[^\\s\"'<>]*gacha[^\\s\"'<>]*",
            Pattern.CASE_INSENSITIVE);

    interface Source {
        InputStream open() throws IOException;
    }

    static String find(Source source) throws IOException {
        String decoded = scan(source, true);
        return decoded != null ? decoded : scan(source, false);
    }

    private static String scan(Source source, boolean decode) throws IOException {
        String last = null;
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        try (InputStream in = new BufferedInputStream(source.open(), 64 * 1024)) {
            int b;
            while ((b = in.read()) != -1) {
                if (decode) b ^= (b & 1) == 0 ? 0xef : 0xa5;
                if (b == '\n' || line.size() >= MAX_LINE) {
                    last = match(line, last);
                    line.reset();
                }
                if (b != '\n') line.write(b);
            }
        }
        return match(line, last);
    }

    private static String match(ByteArrayOutputStream line, String previous) {
        String text = new String(line.toByteArray(), StandardCharsets.UTF_8);
        if (!text.contains("aki-gm-resources")) return previous;
        Matcher m = URL.matcher(text);
        String last = previous;
        while (m.find()) last = m.group();
        return last;
    }
}
