package fr.svg2print.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Recherche de fichiers sur le téléphone et la carte SD : parcours repris de l'appli Gestion
 * (FileScanner / FsEngine) : fichiers cachés, Android/data et Android/obb ignorés, 16 niveaux au plus.
 * Lecture seule : l'appli ne modifie et ne supprime aucun fichier trouvé.
 */
@CapacitorPlugin(name = "FileFinder", permissions = {
    @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
})
public class FileFinderPlugin extends Plugin {
    private static final int MAX_DEPTH = 16;
    private static final int MAX_FILES = 20000;

    private static class Dir {
        final File file; final int depth; final File root; final String label;
        Dir(File file, int depth, File root, String label) { this.file = file; this.depth = depth; this.root = root; this.label = label; }
    }

    private boolean granted() {
        if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    private void answer(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", granted());
        call.resolve(r);
    }

    @PluginMethod
    public void access(PluginCall call) { answer(call); }

    /** Android 11+ : écran « Accès à tous les fichiers » (la réponse se lit au retour) ; avant : question habituelle. */
    @PluginMethod
    public void requestAccess(PluginCall call) {
        if (granted()) { answer(call); return; }
        if (Build.VERSION.SDK_INT < 30) {
            requestPermissionForAlias("storage", call, "storageAnswer");
            return;
        }
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + getContext().getPackageName())));
        } catch (Exception e) {
            try { getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)); }
            catch (Exception e2) { call.reject("Réglage introuvable : Paramètres › Applications › SVG2Print › Autorisations"); return; }
        }
        answer(call);
    }

    @PermissionCallback
    private void storageAnswer(PluginCall call) {
        if (getPermissionState("storage") != PermissionState.GRANTED) {
            call.reject("Accès refusé : Paramètres › Applications › SVG2Print › Autorisations");
            return;
        }
        answer(call);
    }

    private List<Dir> roots() {
        List<Dir> out = new ArrayList<>();
        File primary = Environment.getExternalStorageDirectory();
        out.add(new Dir(primary, 0, primary, ""));
        if (Build.VERSION.SDK_INT >= 30) {
            StorageManager sm = getContext().getSystemService(StorageManager.class);
            for (StorageVolume v : sm.getStorageVolumes()) {
                File d = v.getDirectory();
                if (d == null || v.isPrimary() || d.equals(primary)) continue;
                String label = v.getDescription(getContext());
                out.add(new Dir(d, 0, d, label != null ? label : d.getName()));
            }
        } else {
            File[] dirs = getContext().getExternalFilesDirs(null);
            for (int i = 1; i < dirs.length; i++) {
                if (dirs[i] == null) continue;
                int cut = dirs[i].getAbsolutePath().indexOf("/Android/");
                if (cut <= 0) continue;
                File d = new File(dirs[i].getAbsolutePath().substring(0, cut));
                out.add(new Dir(d, 0, d, "Carte SD"));
            }
        }
        return out;
    }

    @PluginMethod
    public void scan(final PluginCall call) {
        final Set<String> exts = new HashSet<>();
        try {
            for (Object o : call.getArray("exts", new JSArray()).toList()) exts.add(String.valueOf(o).toLowerCase(Locale.ROOT));
        } catch (Exception e) { call.reject(e.getMessage()); return; }
        if (!granted()) { call.reject("accès aux fichiers non autorisé"); return; }
        new Thread(() -> {
            try {
                JSArray files = new JSArray();
                boolean truncated = false;
                ArrayDeque<Dir> stack = new ArrayDeque<>(roots());
                while (!stack.isEmpty() && !truncated) {
                    Dir d = stack.pop();
                    File[] list = d.file.listFiles();
                    if (list == null) continue; // dossier illisible : on continue
                    String rel = d.file.getAbsolutePath().substring(d.root.getAbsolutePath().length());
                    if (rel.startsWith("/")) rel = rel.substring(1);
                    for (File f : list) {
                        String name = f.getName();
                        if (name.startsWith(".")) continue;
                        int dot = name.lastIndexOf('.');
                        boolean wanted = dot > 0 && exts.contains(name.substring(dot + 1).toLowerCase(Locale.ROOT));
                        if (f.isDirectory()) {
                            boolean priv = rel.equals("Android") && (name.equals("data") || name.equals("obb"));
                            if (!priv && d.depth < MAX_DEPTH) stack.push(new Dir(f, d.depth + 1, d.root, d.label));
                            continue;
                        }
                        if (!wanted) continue;
                        if (files.length() >= MAX_FILES) { truncated = true; break; }
                        JSObject o = new JSObject();
                        o.put("path", f.getAbsolutePath());
                        o.put("name", name);
                        o.put("folder", d.label.isEmpty() ? rel : rel.isEmpty() ? d.label : d.label + "/" + rel);
                        o.put("size", f.length());
                        o.put("modified", f.lastModified());
                        files.put(o);
                    }
                }
                JSObject r = new JSObject();
                r.put("files", files);
                r.put("truncated", truncated);
                call.resolve(r);
            } catch (Exception e) { call.reject(e.getMessage()); }
        }).start();
    }
}
