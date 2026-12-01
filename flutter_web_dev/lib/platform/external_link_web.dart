// ignore: deprecated_member_use, avoid_web_libraries_in_flutter
import 'dart:html' as html;

///Open a catalog photo's source page in a new tab.
void openExternal(String url) {
  html.window.open(url, '_blank');
}
