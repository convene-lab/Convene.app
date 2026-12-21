package app.convene.pulls;

interface IFileService {
    // Transaction code reserved by Shizuku for tearing down a user service.
    void destroy() = 16777114;
    String findConveneUrl() = 1;
}
