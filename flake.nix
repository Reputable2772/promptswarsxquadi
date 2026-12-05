{
  description = "OfferShield - AI-Powered Job, Internship & Task Scam Forensic Inspector (PromptWars x Quad Bengaluru)";

  inputs = {
    nixpkgs.url = "nixpkgs";
  };

  outputs = { self, nixpkgs }:
    let
      supportedSystems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAllSystems = nixpkgs.lib.genAttrs supportedSystems;
    in
    {
      devShells = forAllSystems (system:
        let
          pkgs = import nixpkgs { inherit system; };
        in
        {
          default = pkgs.mkShellNoCC {
            name = "offershield-dev";
            packages = with pkgs; [
              nodejs_22
              git
            ];

            shellHook = ''
              export PATH="$PWD/node_modules/.bin:$PATH"
              echo "OfferShield devShell ready (Node $(node -v), npm $(npm -v))"
            '';
          };
        });
    };
}
