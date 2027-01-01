package app.shell;

import android.os.Bundle;
import android.os.Environment;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        // Photos of bills taken earlier: they have been sent, or weren't wanted.
        File folder = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        File[] old = folder == null ? null : folder.listFiles();
        if (old != null) for (File f : old) f.delete();
    }
}
