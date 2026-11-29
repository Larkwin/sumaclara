// The CloudFront viewer-request function: which file each address serves.
// One distribution answers several host names, so the host decides.
//
// With a domain (sumaclara.org):
//   sumaclara.org/            the site's home page; any other page path shows it too
//   sumaclara.org/t/<id>      a share link: redirected (301) to app.sumaclara.org/t/<id>
//   www.sumaclara.org/...     redirected (301) to sumaclara.org/...
//   app.sumaclara.org/...     the app, as below
//
// Every host, including the *.cloudfront.net address the first phone builds use:
//   /about                    the site's home page
//   /details                  its long version: the details, the principles, all the sources
//   /privacy                  its privacy policy (linked from the app and the stores)
//   /pitch                    the pitch deck (/pitch#present for the big screen)
//   /app                      where the site's buttons point: app.<domain>/ from the
//                             site's own host, / everywhere else
//   a path with no extension  the app (/, /t/<id>)
//   a file                    served as it is (assets, bundles, the favicon)
//
// Files keep their own paths on every host, and /api/* never reaches this function.
// The rewritten path is the cache key, so the site's pages and the app's never share a cache entry.

/** The function's code. With no domain, it routes the CloudFront address only. */
export function routingCode(domain?: string): string {
  const apex = domain ?? ''
  return `
var APEX = ${JSON.stringify(apex)};
var APP = ${JSON.stringify(apex ? `app.${apex}` : '')};

function query(request) {
  var parts = [];
  for (var key in request.querystring) {
    var q = request.querystring[key];
    var values = q.multiValue ? q.multiValue : [q];
    for (var i = 0; i < values.length; i++) parts.push(values[i].value === '' ? key : key + '=' + values[i].value);
  }
  return parts.length ? '?' + parts.join('&') : '';
}

function redirect(location, status) {
  return {
    statusCode: status,
    statusDescription: status === 301 ? 'Moved Permanently' : 'Found',
    headers: { location: { value: location } },
  };
}

function handler(event) {
  var request = event.request;
  var host = request.headers && request.headers.host ? request.headers.host.value.toLowerCase() : '';
  var uri = request.uri;
  var site = APEX !== '' && host === APEX;

  if (APEX !== '' && host === 'www.' + APEX) return redirect('https://' + APEX + uri + query(request), 301);
  if (uri === '/app' || uri === '/app/') return redirect(site ? 'https://' + APP + '/' : '/', 302);
  if (uri === '/about' || uri === '/about/') {
    request.uri = '/site/index.html';
    return request;
  }
  if (uri === '/details' || uri === '/details/') {
    request.uri = '/site/details.html';
    return request;
  }
  if (uri === '/privacy' || uri === '/privacy/') {
    request.uri = '/site/privacy.html';
    return request;
  }
  if (uri === '/pitch' || uri === '/pitch/') {
    request.uri = '/site/pitch.html';
    return request;
  }

  var isFile = uri.split('/').pop().indexOf('.') !== -1;
  if (site) {
    if (uri.indexOf('/t/') === 0) return redirect('https://' + APP + uri + query(request), 301);
    if (!isFile) request.uri = '/site/index.html';
    return request;
  }
  if (!isFile) request.uri = '/index.html';
  return request;
}`
}
